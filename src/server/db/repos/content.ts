import { getDb, nowIso } from "@/server/db/client"
import { all, one } from "@/server/db/repos/query"

export type WorkspaceRow = {
  id: string
  name: string
  slug: string
  created_at: string
}

export type ItemRow = {
  id: string
  workspace_id: string
  parent_id: string | null
  kind: "folder" | "document"
  name: string
  path: string
  path_key: string
  inherit_acl: number
  require_approval: number
  created_at: string
  updated_at: string
}

export type DocumentRow = {
  item_id: string
  content_hash: string
  current_revision: string | null
  size: number
  updated_at: string
}

export type AclEntryRow = {
  id: string
  item_id: string
  principal_type: "user" | "group"
  principal_id: string
  capability: "view" | "edit" | "manage_access"
  effect: "allow" | "deny"
  created_by: string
  created_at: string
}

export type AuditRow = {
  id: number
  at: string
  actor_user_id: string | null
  actor_type: string | null
  action: string
  target_type: string | null
  target_id: string | null
  detail_json: string | null
}

export function createWorkspace(input: { id: string; name: string; slug: string }): void {
  getDb()
    .prepare("INSERT INTO workspaces (id, name, slug, created_at) VALUES (?, ?, ?, ?)")
    .run(input.id, input.name, input.slug, nowIso())
}

export function getWorkspaceById(id: string): WorkspaceRow | undefined {
  return one<WorkspaceRow>("SELECT * FROM workspaces WHERE id = ?", id)
}

export function getWorkspaceBySlug(slug: string): WorkspaceRow | undefined {
  return one<WorkspaceRow>("SELECT * FROM workspaces WHERE slug = ?", slug)
}

export function listWorkspaces(): WorkspaceRow[] {
  return all<WorkspaceRow>("SELECT * FROM workspaces ORDER BY name")
}

export function getItem(id: string): ItemRow | undefined {
  return one<ItemRow>("SELECT * FROM items WHERE id = ?", id)
}

export function getItemByPathKey(workspaceId: string, pathKey: string): ItemRow | undefined {
  return one<ItemRow>("SELECT * FROM items WHERE workspace_id = ? AND path_key = ?", workspaceId, pathKey)
}

export function listChildren(workspaceId: string, parentId: string | null): ItemRow[] {
  if (parentId === null) {
    return all<ItemRow>(
      "SELECT * FROM items WHERE workspace_id = ? AND parent_id IS NULL ORDER BY kind, name COLLATE NOCASE",
      workspaceId
    )
  }
  return all<ItemRow>(
    "SELECT * FROM items WHERE workspace_id = ? AND parent_id = ? ORDER BY kind, name COLLATE NOCASE",
    workspaceId,
    parentId
  )
}

export function listWorkspaceItems(workspaceId: string): ItemRow[] {
  return all<ItemRow>("SELECT * FROM items WHERE workspace_id = ?", workspaceId)
}

export function insertItem(input: {
  id: string
  workspaceId: string
  parentId: string | null
  kind: "folder" | "document"
  name: string
  path: string
  pathKey: string
  inheritAcl?: boolean
}): void {
  const at = nowIso()
  getDb()
    .prepare(
      "INSERT INTO items (id, workspace_id, parent_id, kind, name, path, path_key, inherit_acl, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .run(
      input.id,
      input.workspaceId,
      input.parentId,
      input.kind,
      input.name,
      input.path,
      input.pathKey,
      input.inheritAcl === false ? 0 : 1,
      at,
      at
    )
}

export function touchItem(id: string): void {
  getDb().prepare("UPDATE items SET updated_at = ? WHERE id = ?").run(nowIso(), id)
}

export function setItemInherit(id: string, inherit: boolean): void {
  getDb().prepare("UPDATE items SET inherit_acl = ?, updated_at = ? WHERE id = ?").run(inherit ? 1 : 0, nowIso(), id)
}

export function setItemRequireApproval(itemId: string, requireApproval: boolean): void {
  getDb()
    .prepare("UPDATE items SET require_approval = ?, updated_at = ? WHERE id = ?")
    .run(requireApproval ? 1 : 0, nowIso(), itemId)
}

export function renameItem(id: string, name: string, path: string, pathKey: string): void {
  getDb()
    .prepare("UPDATE items SET name = ?, path = ?, path_key = ?, updated_at = ? WHERE id = ?")
    .run(name, path, pathKey, nowIso(), id)
}

export function getDocument(itemId: string): DocumentRow | undefined {
  return one<DocumentRow>("SELECT * FROM documents WHERE item_id = ?", itemId)
}

export function upsertDocument(input: {
  itemId: string
  contentHash: string
  revision: string | null
  size: number
}): void {
  getDb()
    .prepare(
      `INSERT INTO documents (item_id, content_hash, current_revision, size, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(item_id) DO UPDATE SET
         content_hash = excluded.content_hash,
         current_revision = excluded.current_revision,
         size = excluded.size,
         updated_at = excluded.updated_at`
    )
    .run(input.itemId, input.contentHash, input.revision, input.size, nowIso())
}

export function listDocumentTitles(workspaceId: string): Map<string, string> {
  const rows = getDb()
    .prepare("SELECT item_id, title FROM documents_fts WHERE workspace_id = ?")
    .all(workspaceId) as Array<{ item_id: string; title: string }>
  return new Map(rows.map((row) => [row.item_id, row.title]))
}

export function listAclEntries(itemId: string): AclEntryRow[] {
  return all<AclEntryRow>("SELECT * FROM acl_entries WHERE item_id = ?", itemId)
}

export function listWorkspaceAcl(workspaceId: string): AclEntryRow[] {
  return all<AclEntryRow>(
    "SELECT e.* FROM acl_entries e JOIN items i ON i.id = e.item_id WHERE i.workspace_id = ?",
    workspaceId
  )
}

export function getAclEntry(
  itemId: string,
  principalType: string,
  principalId: string,
  capability: string
): AclEntryRow | undefined {
  return one<AclEntryRow>(
    "SELECT * FROM acl_entries WHERE item_id = ? AND principal_type = ? AND principal_id = ? AND capability = ?",
    itemId,
    principalType,
    principalId,
    capability
  )
}

export function getAclEntryById(id: string): AclEntryRow | undefined {
  return one<AclEntryRow>("SELECT * FROM acl_entries WHERE id = ?", id)
}

export function insertAclEntry(input: {
  id: string
  itemId: string
  principalType: "user" | "group"
  principalId: string
  capability: "view" | "edit" | "manage_access"
  effect: "allow" | "deny"
  createdBy: string
}): void {
  getDb()
    .prepare(
      `INSERT INTO acl_entries (id, item_id, principal_type, principal_id, capability, effect, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id, principal_type, principal_id, capability) DO UPDATE SET
         effect = excluded.effect,
         created_by = excluded.created_by,
         created_at = excluded.created_at`
    )
    .run(
      input.id,
      input.itemId,
      input.principalType,
      input.principalId,
      input.capability,
      input.effect,
      input.createdBy,
      nowIso()
    )
}

export function deleteAclEntry(id: string): void {
  getDb().prepare("DELETE FROM acl_entries WHERE id = ?").run(id)
}

export function insertAudit(input: {
  actorUserId: string | null
  actorType: string | null
  action: string
  targetType: string | null
  targetId: string | null
  detail?: Record<string, unknown>
}): void {
  getDb()
    .prepare(
      "INSERT INTO audit_events (at, actor_user_id, actor_type, action, target_type, target_id, detail_json) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
    .run(
      nowIso(),
      input.actorUserId,
      input.actorType,
      input.action,
      input.targetType,
      input.targetId,
      input.detail ? JSON.stringify(input.detail) : null
    )
}

export function listAudit(limit = 100): AuditRow[] {
  return all<AuditRow>("SELECT * FROM audit_events ORDER BY id DESC LIMIT ?", limit)
}
