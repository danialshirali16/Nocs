import {
  ancestorsOf,
  canApproveProposals,
  effectiveAccess,
  effectiveEdit,
  effectiveManage,
  effectiveView,
  loadAclContext,
  requireView,
  resolveApprovalPolicy,
  visibleItems,
  type ApprovalPolicy,
} from "@/server/acl/resolve"
import type { Actor } from "@/server/auth/actor"
import {
  getDocument,
  getItem,
  getWorkspaceById,
  listDocumentTitles,
  listWorkspaces,
  type ItemRow,
  type WorkspaceRow,
} from "@/server/db/repo"
import {
  loadPresentationMap,
  repoForItem,
  rootItem,
  workspaceForItem,
  type DocumentView,
  type FolderView,
  type TreeNode,
} from "@/server/documents/common"
import { readWorkingFile } from "@/server/documents/git"
import { documentTitleFromName } from "@/server/documents/paths"
import { NotFoundError } from "@/server/errors"
import { searchWorkspace } from "@/server/search/query"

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
  const presentations = loadPresentationMap(workspaceId)

  const build = (item: ItemRow): TreeNode => {
    const presentation = presentations.get(item.id) ?? null
    const node: TreeNode = {
      id: item.id,
      kind: item.kind,
      name: item.name,
      path: item.path,
      updatedAt: item.updated_at,
      canEdit: effectiveEdit(ctx, item.id).allowed,
      canManage: effectiveManage(ctx, item.id).allowed,
      ...(presentation ? { presentation } : {}),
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
  const presentations = loadPresentationMap(folder.workspace_id)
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
        presentation: presentations.get(child.id) ?? null,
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
