import { getDb, nowIso } from "@/server/db/client"
import { all, one } from "@/server/db/repos/query"

export type UserPinRow = {
  user_id: string
  workspace_id: string
  item_id: string
  pinned_at: string
}

export type UserRecentViewRow = {
  user_id: string
  workspace_id: string
  item_id: string
  viewed_at: string
}

export type ItemPresentationRow = {
  item_id: string
  cover_preset: string | null
  icon_kind: "lucide" | "emoji" | null
  icon_value: string | null
  icon_color: string | null
  updated_by: string | null
  updated_at: string
}

export function listUserPins(userId: string, workspaceId: string): UserPinRow[] {
  return all<UserPinRow>(
    "SELECT * FROM user_pins WHERE user_id = ? AND workspace_id = ? ORDER BY pinned_at DESC",
    userId,
    workspaceId
  )
}

export function isItemPinned(userId: string, itemId: string): boolean {
  return Boolean(
    one<{ present: number }>(
      "SELECT 1 AS present FROM user_pins WHERE user_id = ? AND item_id = ?",
      userId,
      itemId
    )
  )
}

export function pinItem(userId: string, workspaceId: string, itemId: string): void {
  getDb()
    .prepare(
      `INSERT INTO user_pins (user_id, workspace_id, item_id, pinned_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, item_id) DO UPDATE SET pinned_at = excluded.pinned_at`
    )
    .run(userId, workspaceId, itemId, nowIso())
}

export function unpinItem(userId: string, itemId: string): void {
  getDb()
    .prepare("DELETE FROM user_pins WHERE user_id = ? AND item_id = ?")
    .run(userId, itemId)
}

export function recordRecentView(userId: string, workspaceId: string, itemId: string): void {
  const db = getDb()
  db.prepare(
    `INSERT INTO user_recent_views (user_id, workspace_id, item_id, viewed_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, item_id) DO UPDATE SET viewed_at = excluded.viewed_at`
  ).run(userId, workspaceId, itemId, nowIso())
  db.prepare(
    `DELETE FROM user_recent_views
     WHERE user_id = ? AND workspace_id = ?
       AND item_id NOT IN (
         SELECT item_id FROM user_recent_views
         WHERE user_id = ? AND workspace_id = ?
         ORDER BY viewed_at DESC
         LIMIT 50
       )`
  ).run(userId, workspaceId, userId, workspaceId)
}

export function listRecentViews(
  userId: string,
  workspaceId: string,
  limit = 20
): UserRecentViewRow[] {
  return all<UserRecentViewRow>(
    "SELECT * FROM user_recent_views WHERE user_id = ? AND workspace_id = ? ORDER BY viewed_at DESC LIMIT ?",
    userId,
    workspaceId,
    limit
  )
}

export function getItemPresentation(itemId: string): ItemPresentationRow | undefined {
  return one<ItemPresentationRow>("SELECT * FROM item_presentation WHERE item_id = ?", itemId)
}

export function listWorkspacePresentations(workspaceId: string): ItemPresentationRow[] {
  return all<ItemPresentationRow>(
    `SELECT p.* FROM item_presentation p
     JOIN items i ON i.id = p.item_id
     WHERE i.workspace_id = ?`,
    workspaceId
  )
}

export function upsertItemPresentation(input: {
  itemId: string
  coverPreset: string | null
  iconKind: "lucide" | "emoji" | null
  iconValue: string | null
  iconColor: string | null
  updatedBy: string | null
}): void {
  getDb()
    .prepare(
      `INSERT INTO item_presentation (
         item_id, cover_preset, icon_kind, icon_value, icon_color, updated_by, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id) DO UPDATE SET
         cover_preset = excluded.cover_preset,
         icon_kind = excluded.icon_kind,
         icon_value = excluded.icon_value,
         icon_color = excluded.icon_color,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .run(
      input.itemId,
      input.coverPreset,
      input.iconKind,
      input.iconValue,
      input.iconColor,
      input.updatedBy,
      nowIso()
    )
}

export function clearItemPresentation(itemId: string): void {
  getDb().prepare("DELETE FROM item_presentation WHERE item_id = ?").run(itemId)
}

export function getInboxLastSeen(userId: string, workspaceId: string): string | null {
  return (
    one<{ last_seen_at: string }>(
      "SELECT last_seen_at FROM user_inbox_reads WHERE user_id = ? AND workspace_id = ?",
      userId,
      workspaceId
    )?.last_seen_at ?? null
  )
}

export function markInboxSeen(userId: string, workspaceId: string): string {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO user_inbox_reads (user_id, workspace_id, last_seen_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, workspace_id) DO UPDATE SET last_seen_at = excluded.last_seen_at`
    )
    .run(userId, workspaceId, at)
  return at
}
