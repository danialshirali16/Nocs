import { randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import { withKeyLock } from "@/lib/mutex"
import {
  canApproveProposals,
  loadAclContext,
  requireEdit,
  resolveApprovalPolicy,
} from "@/server/acl/resolve"
import type { Actor } from "@/server/auth/actor"
import { workspaceRepoDir } from "@/server/config"
import { tx } from "@/server/db/client"
import {
  beginWriteRequest,
  deleteIntent,
  deleteIntentsByRequest,
  deleteWriteRequest,
  finishWriteRequest,
  getDocument,
  getItem,
  getItemByPathKey,
  getWorkspaceById,
  getWriteRequest,
  insertAudit,
  insertItem,
  insertProposal,
  insertWriteIntent,
  touchItem,
  upsertDocument,
  type ItemRow,
} from "@/server/db/repo"
import {
  assertContent,
  contentHash,
  repoForItem,
  requestIdentity,
  trailers,
  writeFileAtomic,
  type DocumentWriteResult,
} from "@/server/documents/common"
import {
  authorFor,
  commitFile,
  findCommitByRequest,
  headRevision,
  isAncestorOfHead,
  isRevisionInHistory,
  lastTouchRevision,
  readWorkingFile,
  showFile,
} from "@/server/documents/git"
import {
  documentTitleFromName,
  joinPath,
  normalizeName,
  pathKeyFor,
  titleFromMarkdown,
} from "@/server/documents/paths"
import { buildReviewDiffUrl, notifyAgentDocumentWrite } from "@/server/documents/webhook"
import { ConflictError, InvalidInputError, NotFoundError } from "@/server/errors"
import {
  persistProposalCitations,
  persistRevisionEvidence,
  prepareEvidenceForWrite,
  type EditEvidenceInput,
} from "@/server/evidence/service"
import { updateSearchIndex } from "@/server/search/index"

function syncPublishedDocument(input: {
  itemId: string
  workspaceId: string
  fallbackTitle: string
  content: string
  contentHash: string
  revision: string
}): void {
  upsertDocument({
    itemId: input.itemId,
    contentHash: input.contentHash,
    revision: input.revision,
    size: Buffer.byteLength(input.content, "utf8"),
  })
  touchItem(input.itemId)
  updateSearchIndex({
    itemId: input.itemId,
    workspaceId: input.workspaceId,
    title: titleFromMarkdown(input.content, input.fallbackTitle),
    content: input.content,
  })
}

function maybeNotifyAgentWrite(input: {
  actor: Actor
  event: "document.agent_created" | "document.agent_updated"
  workspaceId: string
  documentId: string
  documentPath: string
  revision: string
  baseRevision: string | null
}): void {
  const { actor } = input
  if (!actor.user.is_agent && actor.source !== "mcp") return
  const workspace = getWorkspaceById(input.workspaceId)
  if (!workspace) return
  notifyAgentDocumentWrite({
    event: input.event,
    workspaceSlug: workspace.slug,
    documentId: input.documentId,
    documentPath: input.documentPath,
    revision: input.revision,
    baseRevision: input.baseRevision,
    actorName: actor.user.name,
    actorType: actor.user.is_agent ? "agent" : "user",
    source: actor.source,
    reviewDiffUrl: buildReviewDiffUrl(workspace.slug, input.documentId, input.revision),
    timestamp: new Date().toISOString(),
  })
}

export async function createFolder(
  actor: Actor,
  parentId: string,
  rawName: string
): Promise<ItemRow> {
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
        syncPublishedDocument({
          itemId: existing.id,
          workspaceId: folder.workspace_id,
          fallbackTitle: title,
          content: markdown,
          contentHash: hash,
          revision,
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
      syncPublishedDocument({
        itemId,
        workspaceId: folder.workspace_id,
        fallbackTitle: title,
        content: markdown,
        contentHash: hash,
        revision,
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
    maybeNotifyAgentWrite({
      actor,
      event: "document.agent_created",
      workspaceId: folder.workspace_id,
      documentId: itemId,
      documentPath: fullPath,
      revision,
      baseRevision: null,
    })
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
        syncPublishedDocument({
          itemId: item.id,
          workspaceId: item.workspace_id,
          fallbackTitle: documentTitleFromName(item.name),
          content: markdown,
          contentHash: hash,
          revision: existingCommit.revision,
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
      syncPublishedDocument({
        itemId: item.id,
        workspaceId: item.workspace_id,
        fallbackTitle: documentTitleFromName(item.name),
        content: markdown,
        contentHash: hash,
        revision,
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
    maybeNotifyAgentWrite({
      actor,
      event: "document.agent_updated",
      workspaceId: item.workspace_id,
      documentId: item.id,
      documentPath: item.path,
      revision,
      baseRevision: input.baseRevision,
    })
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
  if (!inHistory || !ancestor) {
    throw new InvalidInputError("That revision is not in this document's history")
  }
  const content = await showFile(repo, input.targetRevision, item.path)
  if (content === null) throw new NotFoundError("That revision has no content for this document")

  const hash = contentHash(content)
  const doc = getDocument(item.id)
  if (
    doc &&
    doc.content_hash === hash &&
    (await lastTouchRevision(repo, item.path)) === input.baseRevision
  ) {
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
        syncPublishedDocument({
          itemId: item.id,
          workspaceId: item.workspace_id,
          fallbackTitle: documentTitleFromName(item.name),
          content,
          contentHash: hash,
          revision: existingCommit.revision,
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
      syncPublishedDocument({
        itemId: item.id,
        workspaceId: item.workspace_id,
        fallbackTitle: documentTitleFromName(item.name),
        content,
        contentHash: hash,
        revision,
      })
      finishWriteRequest(identity.scopeId, identity.key, response)
      deleteIntentsByRequest(identity.requestId)
    })
    maybeNotifyAgentWrite({
      actor,
      event: "document.agent_updated",
      workspaceId: item.workspace_id,
      documentId: item.id,
      documentPath: item.path,
      revision,
      baseRevision: input.baseRevision,
    })
    return response
  })
}
