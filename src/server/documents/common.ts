import { createHash, randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"

import {
  isCoverPresetId,
  isCuratedIconId,
  isIconColorId,
  type ItemPresentation,
} from "@/lib/presentation"
import type { Actor } from "@/server/auth/actor"
import { config, workspaceRepoDir } from "@/server/config"
import {
  getWorkspaceById,
  getWorkspaceBySlug,
  listChildren,
  listWorkspacePresentations,
  type ItemPresentationRow,
  type ItemRow,
  type WorkspaceRow,
} from "@/server/db/repo"
import { hashContent, initRepo } from "@/server/documents/git"
import { InvalidInputError, NotFoundError } from "@/server/errors"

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
    presentation?: ItemPresentation | null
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
  presentation?: ItemPresentation | null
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

export type PinnedItemView = {
  id: string
  kind: "folder" | "document"
  title: string
  href: string
  pinnedAt: string
  presentation: ItemPresentation | null
}

export type RecentDocumentView = {
  id: string
  title: string
  href: string
  updatedAt: string
  viewedAt?: string
  locationLabel: string | null
  locationHref: string | null
  canEdit: boolean
  editHref?: string
  historyHref: string
  accessHref?: string
  downloadHref: string
  presentation: ItemPresentation | null
  author?: {
    revision: string
    name: string
    actorType: string | null
    source: string | null
  }
}

export type AgentActivityItemView = {
  documentId: string
  title: string
  locationLabel: string | null
  revision: string
  authorName: string
  source: string | null
  date: string
  diffHref: string
  documentHref: string
  unread: boolean
}

export function assertContent(markdown: string): string {
  if (typeof markdown !== "string") throw new InvalidInputError("Markdown must be a string")
  const normalized = markdown.replace(/\r\n?/g, "\n")
  if (normalized.includes("\u0000")) throw new InvalidInputError("Content contains a NUL character")
  if (Buffer.byteLength(normalized, "utf8") > config.documentMaxBytes) {
    throw new InvalidInputError(`Document exceeds ${config.documentMaxBytes} bytes`)
  }
  return normalized
}

export function contentHash(markdown: string): string {
  return hashContent(markdown)
}

export function requestIdentity(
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

export function trailers(input: {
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

export async function writeFileAtomic(
  repo: string,
  relativePath: string,
  content: string
): Promise<void> {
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

export function workspaceForItem(item: ItemRow): WorkspaceRow {
  const workspace = getWorkspaceById(item.workspace_id)
  if (!workspace) throw new NotFoundError()
  return workspace
}

export async function repoForItem(item: ItemRow): Promise<string> {
  const repo = workspaceRepoDir(item.workspace_id)
  await initRepo(repo)
  return repo
}

export function resolveWorkspace(slugOrId: string): WorkspaceRow | undefined {
  return getWorkspaceBySlug(slugOrId) ?? getWorkspaceById(slugOrId)
}

export function rootItem(workspaceId: string): ItemRow | undefined {
  return listChildren(workspaceId, null).find(
    (item) => item.kind === "folder" && item.parent_id === null
  )
}

export function toItemPresentation(row?: ItemPresentationRow | null): ItemPresentation | null {
  if (!row) return null
  const coverPreset = isCoverPresetId(row.cover_preset) ? row.cover_preset : null
  const iconKind = row.icon_kind === "lucide" || row.icon_kind === "emoji" ? row.icon_kind : null
  const iconValue =
    iconKind === "lucide"
      ? isCuratedIconId(row.icon_value)
        ? row.icon_value
        : null
      : iconKind === "emoji"
        ? row.icon_value
        : null
  const iconColor =
    iconKind === "lucide" && iconValue
      ? isIconColorId(row.icon_color)
        ? row.icon_color
        : "emerald"
      : null
  if (!coverPreset && !iconValue) return null
  return {
    coverPreset,
    iconKind: iconValue ? iconKind : null,
    iconValue,
    iconColor,
  }
}

export function loadPresentationMap(
  workspaceId: string
): Map<string, ItemPresentation | null> {
  const presentations = new Map<string, ItemPresentation | null>()
  for (const row of listWorkspacePresentations(workspaceId)) {
    presentations.set(row.item_id, toItemPresentation(row))
  }
  return presentations
}
