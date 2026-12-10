import {
  normalizePresentationInput,
  type ItemPresentation,
  type ItemPresentationInput,
} from "@/lib/presentation"
import {
  effectiveEdit,
  effectiveManage,
  effectiveView,
  loadAclContext,
  requireEdit,
  requireView,
} from "@/server/acl/resolve"
import type { Actor } from "@/server/auth/actor"
import { workspaceRepoDir } from "@/server/config"
import {
  clearItemPresentation,
  getDocument,
  getInboxLastSeen,
  getItem,
  getItemPresentation,
  getWorkspaceById,
  isItemPinned,
  listDocumentTitles,
  listRecentViews,
  listUserPins,
  markInboxSeen,
  pinItem,
  recordRecentView,
  unpinItem,
  upsertItemPresentation,
  type ItemRow,
} from "@/server/db/repo"
import {
  loadPresentationMap,
  rootItem,
  toItemPresentation,
  type AgentActivityItemView,
  type PinnedItemView,
  type RecentDocumentView,
} from "@/server/documents/common"
import { latestAuthorsByPath, recentAgentCommits } from "@/server/documents/git"
import { documentTitleFromName } from "@/server/documents/paths"
import { InvalidInputError, NotFoundError } from "@/server/errors"

export function getDocumentPresentation(actor: Actor, itemId: string): ItemPresentation | null {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireView(ctx, item.id)
  return toItemPresentation(getItemPresentation(item.id))
}

export function updateItemPresentation(
  actor: Actor,
  itemId: string,
  input: ItemPresentationInput
): ItemPresentation | null {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireEdit(ctx, item.id)
  const normalized = normalizePresentationInput(input)
  if (!normalized.ok) {
    throw new InvalidInputError(normalized.message)
  }
  if (!normalized.value) {
    clearItemPresentation(item.id)
    return null
  }
  upsertItemPresentation({
    itemId: item.id,
    coverPreset: normalized.value.coverPreset,
    iconKind: normalized.value.iconKind,
    iconValue: normalized.value.iconValue,
    iconColor: normalized.value.iconColor,
    updatedBy: actor.userId,
  })
  return normalized.value
}

export function isPinnedForActor(actor: Actor, itemId: string): boolean {
  const item = getItem(itemId)
  if (!item) return false
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) return false
  return isItemPinned(actor.userId, item.id)
}

export function setPinState(
  actor: Actor,
  itemId: string,
  pinned: boolean
): { pinned: boolean } {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireView(ctx, item.id)
  if (pinned) {
    pinItem(actor.userId, item.workspace_id, item.id)
  } else {
    unpinItem(actor.userId, item.id)
  }
  return { pinned }
}

export function listPinnedItems(
  actor: Actor,
  workspaceId: string,
  workspaceSlug: string
): PinnedItemView[] {
  const root = rootItem(workspaceId)
  if (!root) return []
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) return []
  const titles = listDocumentTitles(workspaceId)
  const presentations = loadPresentationMap(workspaceId)
  const rows = listUserPins(actor.userId, workspaceId)
  const result: PinnedItemView[] = []
  for (const pin of rows) {
    const item = ctx.items.get(pin.item_id)
    if (!item || !effectiveView(ctx, item.id).allowed) continue
    if (item.parent_id === null) continue
    const title =
      item.kind === "document"
        ? (titles.get(item.id) ?? documentTitleFromName(item.name))
        : item.name
    const href =
      item.kind === "folder"
        ? `/w/${workspaceSlug}/f/${item.id}`
        : `/w/${workspaceSlug}/d/${item.id}`
    result.push({
      id: item.id,
      kind: item.kind,
      title,
      href,
      pinnedAt: pin.pinned_at,
      presentation: presentations.get(item.id) ?? null,
    })
  }
  return result
}

export function recordDocumentView(actor: Actor, documentId: string): void {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") return
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) return
  recordRecentView(actor.userId, item.workspace_id, item.id)
}

export async function listRecentDocuments(
  actor: Actor,
  workspaceId: string,
  workspaceSlug: string,
  limit = 25
): Promise<{
  personallyViewed: RecentDocumentView[]
  workspaceUpdated: RecentDocumentView[]
}> {
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) throw new NotFoundError()
  const root = rootItem(workspaceId)
  if (!root) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) throw new NotFoundError()

  const titles = listDocumentTitles(workspaceId)
  const presentations = loadPresentationMap(workspaceId)

  const visibleDocs: ItemRow[] = []
  for (const item of ctx.items.values()) {
    if (item.kind === "document" && effectiveView(ctx, item.id).allowed) {
      visibleDocs.push(item)
    }
  }
  const authorMap = await latestAuthorsByPath(
    workspaceRepoDir(workspaceId),
    visibleDocs.map((doc) => doc.path)
  )

  const toView = (item: ItemRow, viewedAt?: string): RecentDocumentView => {
    const doc = getDocument(item.id)
    const parent = item.parent_id ? ctx.items.get(item.parent_id) : undefined
    const isRootParent = !parent || parent.parent_id === null
    const canEdit = effectiveEdit(ctx, item.id).allowed
    const canManage = effectiveManage(ctx, item.id).allowed
    return {
      id: item.id,
      title: titles.get(item.id) ?? documentTitleFromName(item.name),
      href: `/w/${workspaceSlug}/d/${item.id}`,
      updatedAt: doc?.updated_at ?? item.updated_at,
      viewedAt,
      locationLabel: isRootParent ? workspace.name : parent.name,
      locationHref: isRootParent ? `/w/${workspaceSlug}` : `/w/${workspaceSlug}/f/${parent.id}`,
      canEdit,
      editHref: canEdit ? `/w/${workspaceSlug}/d/${item.id}/edit?mode=visual` : undefined,
      historyHref: `/w/${workspaceSlug}/d/${item.id}/history`,
      accessHref: canManage ? `/w/${workspaceSlug}/d/${item.id}/access` : undefined,
      downloadHref: `/api/documents/${item.id}/raw`,
      presentation: presentations.get(item.id) ?? null,
      author: authorMap.get(item.path),
    }
  }

  const recentViewRows = listRecentViews(actor.userId, workspaceId, limit)
  const personallyViewed: RecentDocumentView[] = []
  for (const row of recentViewRows) {
    const item = ctx.items.get(row.item_id)
    if (!item || item.kind !== "document" || !effectiveView(ctx, item.id).allowed) continue
    personallyViewed.push(toView(item, row.viewed_at))
  }

  const workspaceUpdated = visibleDocs
    .map((item) => toView(item))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, limit)

  return { personallyViewed, workspaceUpdated }
}

export async function workspaceAgentActivity(
  actor: Actor,
  workspaceId: string,
  workspaceSlug: string,
  limit = 15
): Promise<{
  items: AgentActivityItemView[]
  unreadCount: number
  lastSeenAt: string | null
}> {
  const root = rootItem(workspaceId)
  if (!root) return { items: [], unreadCount: 0, lastSeenAt: null }
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) {
    return { items: [], unreadCount: 0, lastSeenAt: null }
  }

  const byPath = new Map<string, ItemRow>()
  for (const item of ctx.items.values()) {
    if (item.kind === "document" && effectiveView(ctx, item.id).allowed) {
      byPath.set(item.path, item)
    }
  }
  const lastSeenAt = getInboxLastSeen(actor.userId, workspaceId)
  const lastSeenMs = lastSeenAt ? Date.parse(lastSeenAt) : Number.NEGATIVE_INFINITY
  if (byPath.size === 0) {
    return { items: [], unreadCount: 0, lastSeenAt }
  }

  const titles = listDocumentTitles(workspaceId)
  const commits = await recentAgentCommits(
    workspaceRepoDir(workspaceId),
    new Set(byPath.keys()),
    limit
  )
  const items: AgentActivityItemView[] = []
  let unreadCount = 0
  for (const commit of commits) {
    const item = byPath.get(commit.path)
    if (!item) continue
    const parent = item.parent_id ? ctx.items.get(item.parent_id) : undefined
    const locationLabel = parent && parent.parent_id !== null ? parent.name : null
    const commitMs = Date.parse(commit.date)
    const unread = Number.isFinite(commitMs) ? commitMs > lastSeenMs : !lastSeenAt
    if (unread) unreadCount += 1
    items.push({
      documentId: item.id,
      title: titles.get(item.id) ?? documentTitleFromName(item.name),
      locationLabel,
      revision: commit.revision,
      authorName: commit.authorName,
      source: commit.source,
      date: commit.date,
      diffHref: `/w/${workspaceSlug}/d/${item.id}/history?revision=${encodeURIComponent(commit.revision)}`,
      documentHref: `/w/${workspaceSlug}/d/${item.id}`,
      unread,
    })
  }
  return { items, unreadCount, lastSeenAt }
}

export function markAgentInboxSeen(
  actor: Actor,
  workspaceId: string
): { lastSeenAt: string } {
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) throw new NotFoundError()
  const root = rootItem(workspaceId)
  if (!root) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, workspaceId)
  if (!effectiveView(ctx, root.id).allowed) throw new NotFoundError()
  return { lastSeenAt: markInboxSeen(actor.userId, workspaceId) }
}
