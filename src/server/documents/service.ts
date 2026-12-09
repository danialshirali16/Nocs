import { createHash, randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import { buildReviewDiffUrl, notifyAgentDocumentWrite } from "@/server/documents/webhook"
import {
  persistProposalCitations,
  persistRevisionEvidence,
  prepareEvidenceForWrite,
  type EditEvidenceInput,
} from "@/server/evidence/service"
import { config, workspaceRepoDir } from "@/server/config"
import type { Actor } from "@/server/auth/actor"
import {
  finishWriteRequest,
  getDocument,
  getItem,
  getItemByPathKey,
  getWriteRequest,
  getWorkspaceById,
  getWorkspaceBySlug,
  insertAudit,
  insertItem,
  insertProposal,
  insertWriteIntent,
  listChildren,
  listWorkspaces,
  touchItem,
  upsertDocument,
  beginWriteRequest,
  deleteIntent,
  deleteIntentsByRequest,
  deleteWriteRequest,
  type ItemRow,
  type WorkspaceRow,
} from "@/server/db/repo"
import {
  canApproveProposals,
  effectiveAccess,
  effectiveEdit,
  effectiveManage,
  effectiveView,
  loadAclContext,
  requireEdit,
  requireView,
  resolveApprovalPolicy,
  visibleItems,
  ancestorsOf,
  type ApprovalPolicy,
} from "@/server/acl/resolve"
import {
  authorFor,
  commitFile,
  findCommitByRequest,
  headRevision,
  isAncestorOfHead,
  isRevisionInHistory,
  diffFile,
  initRepo,
  lastTouchRevision,
  latestAuthorsByPath,
  listRevisions,
  readWorkingFile,
  showFile,
  hashContent,
  type RevisionInfo,
} from "@/server/documents/git"
import {
  documentTitleFromName,
  titleFromMarkdown,
  joinPath,
  normalizeName,
  pathKeyFor,
} from "@/server/documents/paths"
import {
  ConflictError,
  InvalidInputError,
  NotFoundError,
} from "@/server/errors"
import { tx } from "@/server/db/client"
import { updateSearchIndex } from "@/server/search/index"
import { listDocumentTitles } from "@/server/db/repo"
import { searchWorkspace } from "@/server/search/query"
import { withKeyLock } from "@/lib/mutex"

export type DocumentView = {
  id: string
  workspaceId: string
  parentId: string | null
  name: string
  title: string
  path: string
  content: string
  revision: string | null
  updatedAt: string
  size: number
}

export type FolderView = {
  folder: {
    id: string
    workspaceId: string
    parentId: string | null
    name: string
    path: string
    inheritAcl: boolean
    canEdit: boolean
    canManage: boolean
  }
  children: Array<{
    id: string
    kind: "folder" | "document"
    name: string
    title: string
    path: string
    revision: string | null
    updatedAt: string
    canEdit: boolean
    canManage: boolean
  }>
  breadcrumbs: Array<{ id: string; name: string }>
}

export type TreeNode = {
  id: string
  kind: "folder" | "document"
  name: string
  title?: string
  path: string
  updatedAt?: string
  canEdit?: boolean
  canManage?: boolean
  children?: TreeNode[]
}

export type RevisionView = {
  revision: string
  authorName: string
  authorEmail: string
  authorId: string | null
  actorType: string | null
  source: string | null
  tokenId: string | null
  date: string
  subject: string
  restoreOf: string | null
  proposalId: string | null
  approverId: string | null
  approverName: string | null
  current: boolean
}

export type DocumentWriteResult = {
  status: "published" | "proposed"
  revision: string
  unchanged: boolean
  proposalId?: string
}

function assertContent(markdown: string): string {
  if (typeof markdown !== "string") throw new InvalidInputError("Markdown must be a string")
  const normalized = markdown.replace(/\r\n?/g, "\n")
  if (normalized.includes("\u0000")) throw new InvalidInputError("Content contains a NUL character")
  if (Buffer.byteLength(normalized, "utf8") > config.documentMaxBytes) {
    throw new InvalidInputError(`Document exceeds ${config.documentMaxBytes} bytes`)
  }
  return normalized
}

function contentHash(markdown: string): string {
  return hashContent(markdown)
}

function requestIdentity(
  actor: Actor,
  operation: string,
  payload: Record<string, unknown>,
  idempotencyKey?: string
): { scopeId: string; key: string; requestHash: string; requestId: string } {
  const scopeId = actor.tokenId ? `token:${actor.tokenId}` : `user:${actor.userId}`
  const requestHash = createHash("sha256")
    .update(JSON.stringify({ operation, ...payload }))
    .digest("hex")
  const key = idempotencyKey?.trim() || `fingerprint:${requestHash}`
  const requestId = createHash("sha256")
    .update(`${scopeId}\u0000${key}\u0000${requestHash}`)
    .digest("hex")
    .slice(0, 32)
  return { scopeId, key, requestHash, requestId }
}

function trailers(input: {
  actor: Actor
  itemId: string
  requestId: string
  contentHash: string
  baseRevision: string
  restoreOf?: string
}): Record<string, string> {
  const result: Record<string, string> = {
    Document: input.itemId,
    Actor: input.actor.userId,
    "Actor-Type": input.actor.user.is_agent ? "agent" : "user",
    Source: input.actor.source,
    Request: input.requestId,
    "Content-SHA256": input.contentHash,
    "Base-Revision": input.baseRevision,
  }
  if (input.actor.tokenId) result.Token = input.actor.tokenId
  if (input.restoreOf) result["Restore-Of"] = input.restoreOf
  return result
}

async function writeFileAtomic(repo: string, relativePath: string, content: string): Promise<void> {
  const absolute = path.join(repo, relativePath)
  const directory = path.dirname(absolute)
  await fs.mkdir(directory, { recursive: true })
  const temp = path.join(directory, `.nocs-tmp-${randomUUID()}`)
  const handle = await fs.open(temp, "w", 0o600)
  try {
    await handle.writeFile(content, "utf8")
    await handle.sync()
  } finally {
    await handle.close()
  }
  await fs.rename(temp, absolute)
}

function workspaceForItem(item: ItemRow): WorkspaceRow {
  const workspace = getWorkspaceById(item.workspace_id)
  if (!workspace) throw new NotFoundError()
  return workspace
}

async function repoForItem(item: ItemRow): Promise<string> {
  const repo = workspaceRepoDir(item.workspace_id)
  await initRepo(repo)
  return repo
}

export function resolveWorkspace(slugOrId: string): WorkspaceRow | undefined {
  return getWorkspaceBySlug(slugOrId) ?? getWorkspaceById(slugOrId)
}

export function rootItem(workspaceId: string): ItemRow | undefined {
  return listChildren(workspaceId, null).find((item) => item.kind === "folder" && item.parent_id === null)
}

export function listVisibleWorkspaces(actor: Actor): WorkspaceRow[] {
  return listWorkspaces().filter((workspace) => {
    const root = rootItem(workspace.id)
    if (!root) return false
    const ctx = loadAclContext(actor.userId, workspace.id)
    return effectiveView(ctx, root.id).allowed
  })
}

export function workspaceTree(actor: Actor, workspaceId: string): {
  workspace: WorkspaceRow
  root: TreeNode
} {
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) throw new NotFoundError()
  const root = rootItem(workspaceId)
  if (!root) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) throw new NotFoundError()
  const titles = listDocumentTitles(workspaceId)

  const build = (item: ItemRow): TreeNode => {
    const node: TreeNode = {
      id: item.id,
      kind: item.kind,
      name: item.name,
      path: item.path,
      updatedAt: item.updated_at,
      canEdit: effectiveEdit(ctx, item.id).allowed,
      canManage: effectiveManage(ctx, item.id).allowed,
      ...(item.kind === "document"
        ? { title: titles.get(item.id) ?? documentTitleFromName(item.name) }
        : {}),
    }
    if (item.kind === "folder") {
      node.children = (ctx.children.get(item.id) ?? [])
        .filter((child) => effectiveView(ctx, child.id).allowed)
        .map(build)
    }
    return node
  }
  return { workspace, root: build(root) }
}

export function listFolder(actor: Actor, folderId: string): FolderView {
  const folder = getItem(folderId)
  if (!folder || folder.kind !== "folder") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, folder.workspace_id)
  requireView(ctx, folder.id)

  const titles = listDocumentTitles(folder.workspace_id)
  const children = (ctx.children.get(folder.id) ?? [])
    .filter((child) => effectiveView(ctx, child.id).allowed)
    .map((child) => {
      const doc = child.kind === "document" ? getDocument(child.id) : undefined
      return {
        id: child.id,
        kind: child.kind,
        name: child.name,
        title:
          child.kind === "document"
            ? (titles.get(child.id) ?? documentTitleFromName(child.name))
            : child.name,
        path: child.path,
        revision: doc?.current_revision ?? null,
        updatedAt: doc?.updated_at ?? child.updated_at,
        canEdit: effectiveEdit(ctx, child.id).allowed,
        canManage: effectiveManage(ctx, child.id).allowed,
      }
    })

  const breadcrumbs = [
    ...ancestorsOf(ctx, folder.id)
      .reverse()
      .map((item) => ({ id: item.id, name: item.name })),
    { id: folder.id, name: folder.name },
  ]

  return {
    folder: {
      id: folder.id,
      workspaceId: folder.workspace_id,
      parentId: folder.parent_id,
      name: folder.name,
      path: folder.path,
      inheritAcl: folder.inherit_acl === 1,
      canEdit: effectiveEdit(ctx, folder.id).allowed,
      canManage: effectiveManage(ctx, folder.id).allowed,
    },
    children,
    breadcrumbs,
  }
}

export function documentMeta(actor: Actor, documentId: string): {
  item: ItemRow
  workspace: WorkspaceRow
  access: ReturnType<typeof effectiveAccess>
  revision: string | null
  approvalPolicy: ApprovalPolicy
  canApprove: boolean
} {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) throw new NotFoundError()
  const doc = getDocument(item.id)
  return {
    item,
    workspace: workspaceForItem(item),
    access: effectiveAccess(ctx, item.id),
    revision: doc?.current_revision ?? null,
    approvalPolicy: resolveApprovalPolicy(ctx, item.id),
    canApprove: canApproveProposals(ctx, item.id, Boolean(actor.user.is_agent)),
  }
}

export async function readDocument(actor: Actor, documentId: string): Promise<DocumentView> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  const content = await readWorkingFile(repo, meta.item.path)
  if (content === null) throw new NotFoundError()
  const doc = getDocument(meta.item.id)
  return {
    id: meta.item.id,
    workspaceId: meta.item.workspace_id,
    parentId: meta.item.parent_id,
    name: meta.item.name,
    title: documentTitleFromName(meta.item.name),
    path: meta.item.path,
    content,
    revision: doc?.current_revision ?? null,
    updatedAt: doc?.updated_at ?? meta.item.updated_at,
    size: Buffer.byteLength(content, "utf8"),
  }
}

export async function createFolder(actor: Actor, parentId: string, rawName: string): Promise<ItemRow> {
  const parent = getItem(parentId)
  if (!parent || parent.kind !== "folder") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, parent.workspace_id)
  requireEdit(ctx, parent.id)
  const { name } = normalizeName(rawName, "folder")
  const pathKey = pathKeyFor(parent.path, name)
  const fullPath = joinPath(parent.path, name)

  return withKeyLock(parent.workspace_id, async () => {
    if (getItemByPathKey(parent.workspace_id, pathKey)) {
      throw new InvalidInputError("An item with that name already exists")
    }
    const id = randomUUID()
    insertItem({
      id,
      workspaceId: parent.workspace_id,
      parentId: parent.id,
      kind: "folder",
      name,
      path: fullPath,
      pathKey,
    })
    await fs.mkdir(path.join(workspaceRepoDir(parent.workspace_id), fullPath), { recursive: true })
    return getItem(id) as ItemRow
  })
}

export async function createDocument(
  actor: Actor,
  input: {
    folderId: string
    filename: string
    markdown: string
    idempotencyKey?: string
    evidence?: EditEvidenceInput
  }
): Promise<{ documentId: string; revision: string; title: string }> {
  const folder = getItem(input.folderId)
  if (!folder || folder.kind !== "folder") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, folder.workspace_id)
  requireEdit(ctx, folder.id)
  const markdown = assertContent(input.markdown)
  const preparedEvidence = await prepareEvidenceForWrite(actor, folder.workspace_id, input.evidence)
  const { name, title } = normalizeName(input.filename, "document")
  const pathKey = pathKeyFor(folder.path, name)
  const fullPath = joinPath(folder.path, name)
  const hash = contentHash(markdown)
  const identity = requestIdentity(
    actor,
    "create",
    { folderId: folder.id, name, hash },
    input.idempotencyKey
  )

  const stored = getWriteRequest(identity.scopeId, identity.key)
  if (stored?.status === "done") {
    if (stored.request_hash !== identity.requestHash) {
      throw new InvalidInputError("Idempotency key was reused with a different request")
    }
    return JSON.parse(stored.response_json ?? "{}")
  }

  const repo = await repoForItem(folder)
  const finalizeCommittedCreate = (docId: string, revision: string) => {
    const response = { documentId: docId, revision, title }
    tx(() => {
      if (!getItem(docId) && !getItemByPathKey(folder.workspace_id, pathKey)) {
        insertItem({
          id: docId,
          workspaceId: folder.workspace_id,
          parentId: folder.id,
          kind: "document",
          name,
          path: fullPath,
          pathKey,
        })
      }
      const existing = getItem(docId) ?? getItemByPathKey(folder.workspace_id, pathKey)
      if (existing) {
        touchItem(existing.id)
        upsertDocument({
          itemId: existing.id,
          contentHash: hash,
          revision,
          size: Buffer.byteLength(markdown, "utf8"),
        })
        updateSearchIndex({
          itemId: existing.id,
          workspaceId: folder.workspace_id,
          title: titleFromMarkdown(markdown, title),
          content: markdown,
        })
        response.documentId = existing.id
      }
      beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
      finishWriteRequest(identity.scopeId, identity.key, response)
      deleteIntentsByRequest(identity.requestId)
    })
    return response
  }

  return withKeyLock(folder.workspace_id, async () => {
    const existingCommit = await findCommitByRequest(repo, identity.requestId)
    if (existingCommit) {
      const docId = existingCommit.trailers.Document || randomUUID()
      return finalizeCommittedCreate(docId, existingCommit.revision)
    }
    if (getItemByPathKey(folder.workspace_id, pathKey)) {
      throw new InvalidInputError("An item with that name already exists")
    }
    const itemId = randomUUID()
    const intentId = randomUUID()
    insertWriteIntent({
      id: intentId,
      requestId: identity.requestId,
      actorId: actor.userId,
      actorType: actor.user.is_agent ? "agent" : "user",
      source: actor.source,
      tokenId: actor.tokenId ?? null,
      itemId,
      path: fullPath,
      baseRevision: null,
      contentHash: hash,
      idempotencyKey: identity.key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
    let revision: string
    try {
      revision = await commitFile(repo, {
        relativePath: fullPath,
        content: markdown,
        subject: `Create ${fullPath}`,
        author: authorFor(actor.user.name, actor.userId),
        trailers: trailers({
          actor,
          itemId,
          requestId: identity.requestId,
          contentHash: hash,
          baseRevision: "",
        }),
      })
    } catch (error) {
      await fs.rm(path.join(repo, fullPath), { force: true })
      deleteIntent(intentId)
      deleteWriteRequest(identity.scopeId, identity.key)
      throw error
    }

    insertItem({
      id: itemId,
      workspaceId: folder.workspace_id,
      parentId: folder.id,
      kind: "document",
      name,
      path: fullPath,
      pathKey,
    })
    tx(() => {
      touchItem(itemId)
      upsertDocument({ itemId, contentHash: hash, revision, size: Buffer.byteLength(markdown, "utf8") })
      updateSearchIndex({
        itemId,
        workspaceId: folder.workspace_id,
        title: titleFromMarkdown(markdown, title),
        content: markdown,
      })
      if (preparedEvidence) {
        persistRevisionEvidence({
          workspaceId: folder.workspace_id,
          itemId,
          revision,
          createdBy: actor.userId,
          evidence: preparedEvidence,
        })
      }
      const response = { documentId: itemId, revision, title }
      finishWriteRequest(identity.scopeId, identity.key, response)
      deleteIntentsByRequest(identity.requestId)
    })
    if (actor.user.is_agent || actor.source === "mcp") {
      const workspace = getWorkspaceById(folder.workspace_id)
      if (workspace) {
        notifyAgentDocumentWrite({
          event: "document.agent_created",
          workspaceSlug: workspace.slug,
          documentId: itemId,
          documentPath: fullPath,
          revision,
          baseRevision: null,
          actorName: actor.user.name,
          actorType: actor.user.is_agent ? "agent" : "user",
          source: actor.source,
          reviewDiffUrl: buildReviewDiffUrl(workspace.slug, itemId, revision),
          timestamp: new Date().toISOString(),
        })
      }
    }
    return { documentId: itemId, revision, title }
  })
}

export async function updateDocument(
  actor: Actor,
  input: {
    documentId: string
    baseRevision: string
    markdown: string
    idempotencyKey?: string
    title?: string
    propose?: boolean
    evidence?: EditEvidenceInput
  }
): Promise<DocumentWriteResult> {
  const item = getItem(input.documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireEdit(ctx, item.id)
  const markdown = assertContent(input.markdown)
  const preparedEvidence = await prepareEvidenceForWrite(actor, item.workspace_id, input.evidence)
  const hash = contentHash(markdown)
  const approvalPolicy = resolveApprovalPolicy(ctx, item.id)
  const shouldPropose = approvalPolicy.required || Boolean(input.propose)
  const identity = requestIdentity(
    actor,
    shouldPropose ? "propose_update" : "update",
    shouldPropose
      ? {
          documentId: item.id,
          baseRevision: input.baseRevision,
          hash,
          propose: true,
        }
      : {
          documentId: item.id,
          baseRevision: input.baseRevision,
          hash,
        },
    input.idempotencyKey
  )

  const stored = getWriteRequest(identity.scopeId, identity.key)
  if (stored?.status === "done") {
    if (stored.request_hash !== identity.requestHash) {
      throw new InvalidInputError("Idempotency key was reused with a different request")
    }
    return JSON.parse(stored.response_json ?? "{}")
  }

  return withKeyLock(item.workspace_id, async () => {
    const repo = await repoForItem(item)

    if (shouldPropose) {
      const current = (await lastTouchRevision(repo, item.path)) ?? ""
      if (current !== input.baseRevision) {
        throw new ConflictError(current || "unversioned")
      }
      const previous = await readWorkingFile(repo, item.path)
      const committedContent = current ? await showFile(repo, current, item.path) : null
      const doc = getDocument(item.id)
      if (
        previous === markdown &&
        committedContent === markdown &&
        doc?.current_revision === current &&
        doc?.content_hash === hash
      ) {
        return { status: "published", revision: current, unchanged: true }
      }

      const proposalId = randomUUID()
      const response: DocumentWriteResult = {
        status: "proposed",
        proposalId,
        revision: current,
        unchanged: false,
      }
      tx(() => {
        insertProposal({
          id: proposalId,
          workspaceId: item.workspace_id,
          itemId: item.id,
          baseRevision: input.baseRevision,
          proposedContent: markdown,
          proposedHash: hash,
          title: input.title?.trim() || `Proposed update to ${documentTitleFromName(item.name)}`,
          reason: preparedEvidence?.reason ?? "",
          assumptions: preparedEvidence?.assumptions ?? [],
          verifyPoints: preparedEvidence?.verifyPoints ?? [],
          proposerUserId: actor.userId,
          proposerActorType: actor.user.is_agent ? "agent" : "user",
          proposerSource: actor.source,
          proposerTokenId: actor.tokenId ?? null,
        })
        if (preparedEvidence && preparedEvidence.citations.length > 0) {
          persistProposalCitations(proposalId, preparedEvidence.citations)
        }
        beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
        finishWriteRequest(identity.scopeId, identity.key, response)
        insertAudit({
          actorUserId: actor.userId,
          actorType: actor.user.is_agent ? "agent" : "user",
          action: "proposal.created",
          targetType: "proposal",
          targetId: proposalId,
          detail: {
            itemId: item.id,
            baseRevision: input.baseRevision,
            source: actor.source,
            protectedByPolicy: approvalPolicy.required,
          },
        })
      })
      return response
    }

    const existingCommit = await findCommitByRequest(repo, identity.requestId)
    if (existingCommit) {
      const response: DocumentWriteResult = {
        status: "published",
        revision: existingCommit.revision,
        unchanged: false,
      }
      tx(() => {
        upsertDocument({
          itemId: item.id,
          contentHash: hash,
          revision: existingCommit.revision,
          size: Buffer.byteLength(markdown, "utf8"),
        })
        touchItem(item.id)
        updateSearchIndex({
          itemId: item.id,
          workspaceId: item.workspace_id,
          title: titleFromMarkdown(markdown, documentTitleFromName(item.name)),
          content: markdown,
        })
        beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
        finishWriteRequest(identity.scopeId, identity.key, response)
        deleteIntentsByRequest(identity.requestId)
      })
      return response
    }

    const current = (await lastTouchRevision(repo, item.path)) ?? ""
    if (current !== input.baseRevision) {
      throw new ConflictError(current || "unversioned")
    }
    const previous = await readWorkingFile(repo, item.path)
    const committedContent = current ? await showFile(repo, current, item.path) : null
    const doc = getDocument(item.id)
    if (
      previous === markdown &&
      committedContent === markdown &&
      doc?.current_revision === current &&
      doc?.content_hash === hash
    ) {
      return { status: "published", revision: current, unchanged: true }
    }

    const intentId = randomUUID()
    insertWriteIntent({
      id: intentId,
      requestId: identity.requestId,
      actorId: actor.userId,
      actorType: actor.user.is_agent ? "agent" : "user",
      source: actor.source,
      tokenId: actor.tokenId ?? null,
      itemId: item.id,
      path: item.path,
      baseRevision: input.baseRevision,
      contentHash: hash,
      idempotencyKey: identity.key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
    const headBefore = await headRevision(repo)

    let revision: string
    try {
      revision = await commitFile(repo, {
        relativePath: item.path,
        content: markdown,
        subject: `Update ${item.path}`,
        author: authorFor(actor.user.name, actor.userId),
        trailers: trailers({
          actor,
          itemId: item.id,
          requestId: identity.requestId,
          contentHash: hash,
          baseRevision: input.baseRevision,
        }),
      })
    } catch (error) {
      const headAfter = await headRevision(repo)
      if (headAfter === headBefore && previous !== null) {
        await writeFileAtomic(repo, item.path, previous)
      }
      deleteWriteRequest(identity.scopeId, identity.key)
      deleteIntent(intentId)
      throw error
    }

    const response: DocumentWriteResult = { status: "published", revision, unchanged: false }
    tx(() => {
      upsertDocument({
        itemId: item.id,
        contentHash: hash,
        revision,
        size: Buffer.byteLength(markdown, "utf8"),
      })
      touchItem(item.id)
      updateSearchIndex({
        itemId: item.id,
        workspaceId: item.workspace_id,
        title: titleFromMarkdown(markdown, documentTitleFromName(item.name)),
        content: markdown,
      })
      if (preparedEvidence) {
        persistRevisionEvidence({
          workspaceId: item.workspace_id,
          itemId: item.id,
          revision,
          createdBy: actor.userId,
          evidence: preparedEvidence,
        })
      }
      finishWriteRequest(identity.scopeId, identity.key, response)
      deleteIntentsByRequest(identity.requestId)
    })
    if (actor.user.is_agent || actor.source === "mcp") {
      const workspace = getWorkspaceById(item.workspace_id)
      if (workspace) {
        notifyAgentDocumentWrite({
          event: "document.agent_updated",
          workspaceSlug: workspace.slug,
          documentId: item.id,
          documentPath: item.path,
          revision,
          baseRevision: input.baseRevision,
          actorName: actor.user.name,
          actorType: actor.user.is_agent ? "agent" : "user",
          source: actor.source,
          reviewDiffUrl: buildReviewDiffUrl(workspace.slug, item.id, revision),
          timestamp: new Date().toISOString(),
        })
      }
    }
    return response
  })
}

export async function restoreDocument(
  actor: Actor,
  input: {
    documentId: string
    targetRevision: string
    baseRevision: string
    idempotencyKey?: string
    reason?: string
  }
): Promise<DocumentWriteResult> {
  const item = getItem(input.documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireEdit(ctx, item.id)

  const repo = await repoForItem(item)
  const inHistory = await isRevisionInHistory(repo, item.path, input.targetRevision)
  const ancestor = await isAncestorOfHead(repo, input.targetRevision)
  if (!inHistory || !ancestor) throw new InvalidInputError("That revision is not in this document's history")
  const content = await showFile(repo, input.targetRevision, item.path)
  if (content === null) throw new NotFoundError("That revision has no content for this document")

  const hash = contentHash(content)
  const doc = getDocument(item.id)
  if (doc && doc.content_hash === hash && (await lastTouchRevision(repo, item.path)) === input.baseRevision) {
    return { status: "published", revision: input.baseRevision, unchanged: true }
  }

  const approvalPolicy = resolveApprovalPolicy(ctx, item.id)
  const approverCanRestoreDirect = canApproveProposals(ctx, item.id, Boolean(actor.user.is_agent))
  const shouldProposeRestore = approvalPolicy.required && !approverCanRestoreDirect

  const identity = requestIdentity(
    actor,
    shouldProposeRestore ? "propose_restore" : "restore",
    shouldProposeRestore
      ? {
          documentId: item.id,
          targetRevision: input.targetRevision,
          baseRevision: input.baseRevision,
          hash,
          propose: true,
        }
      : {
          documentId: item.id,
          targetRevision: input.targetRevision,
          baseRevision: input.baseRevision,
          hash,
        },
    input.idempotencyKey
  )
  const stored = getWriteRequest(identity.scopeId, identity.key)
  if (stored?.status === "done") {
    if (stored.request_hash !== identity.requestHash) {
      throw new InvalidInputError("Idempotency key was reused with a different request")
    }
    return JSON.parse(stored.response_json ?? "{}")
  }

  return withKeyLock(item.workspace_id, async () => {
    if (shouldProposeRestore) {
      const current = (await lastTouchRevision(repo, item.path)) ?? ""
      if (current !== input.baseRevision) throw new ConflictError(current || "unversioned")

      const proposalId = randomUUID()
      const response: DocumentWriteResult = {
        status: "proposed",
        proposalId,
        revision: current,
        unchanged: false,
      }
      tx(() => {
        insertProposal({
          id: proposalId,
          workspaceId: item.workspace_id,
          itemId: item.id,
          baseRevision: input.baseRevision,
          proposedContent: content,
          proposedHash: hash,
          title: `Restore ${input.targetRevision.slice(0, 8)} of ${documentTitleFromName(item.name)}`,
          reason:
            input.reason?.trim() ||
            `Requested restore of revision ${input.targetRevision.slice(0, 8)}.`,
          assumptions: [],
          verifyPoints: [
            `Verify restoring revision ${input.targetRevision.slice(0, 8)} does not drop required updates from newer revisions.`,
          ],
          proposerUserId: actor.userId,
          proposerActorType: actor.user.is_agent ? "agent" : "user",
          proposerSource: actor.source,
          proposerTokenId: actor.tokenId ?? null,
          restoreOf: input.targetRevision,
        })
        beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
        finishWriteRequest(identity.scopeId, identity.key, response)
        insertAudit({
          actorUserId: actor.userId,
          actorType: actor.user.is_agent ? "agent" : "user",
          action: "proposal.created",
          targetType: "proposal",
          targetId: proposalId,
          detail: {
            itemId: item.id,
            baseRevision: input.baseRevision,
            restoreOf: input.targetRevision,
            source: actor.source,
          },
        })
      })
      return response
    }

    const existingCommit = await findCommitByRequest(repo, identity.requestId)
    if (existingCommit) {
      const response: DocumentWriteResult = {
        status: "published",
        revision: existingCommit.revision,
        unchanged: false,
      }
      tx(() => {
        upsertDocument({
          itemId: item.id,
          contentHash: hash,
          revision: existingCommit.revision,
          size: Buffer.byteLength(content, "utf8"),
        })
        touchItem(item.id)
        updateSearchIndex({
          itemId: item.id,
          workspaceId: item.workspace_id,
          title: titleFromMarkdown(content, documentTitleFromName(item.name)),
          content,
        })
        beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
        finishWriteRequest(identity.scopeId, identity.key, response)
        deleteIntentsByRequest(identity.requestId)
      })
      return response
    }
    const current = (await lastTouchRevision(repo, item.path)) ?? ""
    if (current !== input.baseRevision) throw new ConflictError(current || "unversioned")

    beginWriteRequest(identity.scopeId, identity.key, identity.requestHash)
    const intentId = randomUUID()
    insertWriteIntent({
      id: intentId,
      requestId: identity.requestId,
      actorId: actor.userId,
      actorType: actor.user.is_agent ? "agent" : "user",
      source: actor.source,
      tokenId: actor.tokenId ?? null,
      itemId: item.id,
      path: item.path,
      baseRevision: input.baseRevision,
      contentHash: hash,
      idempotencyKey: identity.key,
      requestHash: identity.requestHash,
    })
    let revision: string
    try {
      revision = await commitFile(repo, {
        relativePath: item.path,
        content,
        subject: `Restore ${input.targetRevision.slice(0, 8)} of ${item.path}`,
        author: authorFor(actor.user.name, actor.userId),
        trailers: trailers({
          actor,
          itemId: item.id,
          requestId: identity.requestId,
          contentHash: hash,
          baseRevision: input.baseRevision,
          restoreOf: input.targetRevision,
        }),
      })
    } catch (error) {
      deleteWriteRequest(identity.scopeId, identity.key)
      deleteIntent(intentId)
      throw error
    }

    const response: DocumentWriteResult = { status: "published", revision, unchanged: false }
    tx(() => {
      upsertDocument({
        itemId: item.id,
        contentHash: hash,
        revision,
        size: Buffer.byteLength(content, "utf8"),
      })
      touchItem(item.id)
      updateSearchIndex({
        itemId: item.id,
        workspaceId: item.workspace_id,
        title: titleFromMarkdown(content, documentTitleFromName(item.name)),
        content,
      })
      finishWriteRequest(identity.scopeId, identity.key, response)
      deleteIntentsByRequest(identity.requestId)
    })
    if (actor.user.is_agent || actor.source === "mcp") {
      const workspace = getWorkspaceById(item.workspace_id)
      if (workspace) {
        notifyAgentDocumentWrite({
          event: "document.agent_updated",
          workspaceSlug: workspace.slug,
          documentId: item.id,
          documentPath: item.path,
          revision,
          baseRevision: input.baseRevision,
          actorName: actor.user.name,
          actorType: actor.user.is_agent ? "agent" : "user",
          source: actor.source,
          reviewDiffUrl: buildReviewDiffUrl(workspace.slug, item.id, revision),
          timestamp: new Date().toISOString(),
        })
      }
    }
    return response
  })
}

function toRevisionView(revision: RevisionInfo, current: string | null): RevisionView {
  return {
    revision: revision.revision,
    authorName: revision.authorName,
    authorEmail: revision.authorEmail,
    authorId: revision.trailers.Actor ?? null,
    actorType: revision.trailers["Actor-Type"] ?? null,
    source: revision.trailers.Source ?? null,
    tokenId: revision.trailers.Token ?? null,
    date: revision.date,
    subject: revision.subject,
    restoreOf: revision.trailers["Restore-Of"] ?? null,
    proposalId: revision.trailers.Proposal ?? null,
    approverId: revision.trailers.Approver ?? null,
    approverName: revision.trailers["Approver-Name"] ?? null,
    current: revision.revision === current,
  }
}

export async function documentHistory(actor: Actor, documentId: string): Promise<{
  document: ItemRow
  currentRevision: string | null
  revisions: RevisionView[]
}> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  const current = await lastTouchRevision(repo, meta.item.path)
  const revisions = await listRevisions(repo, meta.item.path)
  return {
    document: meta.item,
    currentRevision: current,
    revisions: revisions.map((revision) => toRevisionView(revision, current)),
  }
}

export async function documentDiff(
  actor: Actor,
  documentId: string,
  input: { from?: string; to?: string }
): Promise<{ from: string | null; to: string; diff: string; currentRevision: string | null }> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  const current = await lastTouchRevision(repo, meta.item.path)
  if (!current) throw new NotFoundError("This document has no revisions")
  const to = input.to ?? current
  let from = input.from ?? null
  if (!from) {
    const revisions = await listRevisions(repo, meta.item.path)
    const index = revisions.findIndex((revision) => revision.revision === to)
    from = index >= 0 && index + 1 < revisions.length ? revisions[index + 1].revision : null
  }
  if (!(await isRevisionInHistory(repo, meta.item.path, to))) {
    throw new InvalidInputError("Unknown revision")
  }
  if (from && !(await isRevisionInHistory(repo, meta.item.path, from))) {
    throw new InvalidInputError("Unknown revision")
  }
  const diff = await diffFile(repo, from, to, meta.item.path)
  return { from, to, diff, currentRevision: current }
}

export async function readDocumentAtRevision(
  actor: Actor,
  documentId: string,
  revision: string
): Promise<string | null> {
  const meta = documentMeta(actor, documentId)
  const repo = await repoForItem(meta.item)
  if (!(await isRevisionInHistory(repo, meta.item.path, revision))) {
    throw new InvalidInputError("Unknown revision")
  }
  return showFile(repo, revision, meta.item.path)
}

export async function folderDocumentAuthors(
  actor: Actor,
  workspaceId: string,
  documentPaths: string[]
): Promise<
  Map<string, { revision: string; name: string; actorType: string | null; source: string | null }>
> {
  const root = rootItem(workspaceId)
  if (!root) return new Map()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) return new Map()
  const allowedPaths = new Set<string>()
  for (const item of ctx.items.values()) {
    if (item.kind === "document" && effectiveView(ctx, item.id).allowed) {
      allowedPaths.add(item.path)
    }
  }
  const visiblePaths = documentPaths.filter((docPath) => allowedPaths.has(docPath))
  if (visiblePaths.length === 0) return new Map()
  const repo = workspaceRepoDir(workspaceId)
  return latestAuthorsByPath(repo, visiblePaths)
}

export function searchDocuments(
  actor: Actor,
  workspaceId: string,
  input: { query: string; cursor?: string; limit?: number; includeCount?: boolean }
): ReturnType<typeof searchWorkspace> {
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) throw new NotFoundError()
  const root = rootItem(workspaceId)
  if (!root) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) throw new NotFoundError()
  return searchWorkspace(ctx, input)
}

export function folderAccess(actor: Actor, itemId: string) {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  return { item, ctx }
}

export function visibleWorkspaceItems(actor: Actor, workspaceId: string): ItemRow[] {
  const ctx = loadAclContext(actor.userId, workspaceId)
  return visibleItems(ctx)
}
