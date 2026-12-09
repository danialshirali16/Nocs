import { getDb, nowIso } from "@/server/db/client"

export type UserRow = {
  id: string
  email: string
  name: string
  password_hash: string | null
  is_agent: number
  is_admin: number
  active: number
  created_at: string
}

export type GroupRow = {
  id: string
  name: string
  created_at: string
}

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

export type TokenRow = {
  id: string
  owner_user_id: string
  name: string
  prefix: string
  token_hash: string
  scopes: string
  expires_at: string
  revoked_at: string | null
  last_used_at: string | null
  created_by: string
  created_at: string
}

export type SessionRow = {
  id_hash: string
  user_id: string
  created_at: string
  expires_at: string
  last_seen_at: string
}

export type WriteIntentRow = {
  id: string
  request_id: string
  actor_id: string
  actor_type: string
  source: string
  token_id: string | null
  item_id: string | null
  path: string | null
  base_revision: string | null
  content_hash: string | null
  idempotency_key: string | null
  request_hash: string | null
  status: string
  created_at: string
}

function one<T>(sql: string, ...params: unknown[]): T | undefined {
  return getDb().prepare(sql).get(...(params as never[])) as T | undefined
}

function all<T>(sql: string, ...params: unknown[]): T[] {
  return getDb().prepare(sql).all(...(params as never[])) as T[]
}

export function getUserById(id: string): UserRow | undefined {
  return one<UserRow>("SELECT * FROM users WHERE id = ?", id)
}

export function getUserByEmail(email: string): UserRow | undefined {
  return one<UserRow>("SELECT * FROM users WHERE email = ?", email)
}

export function createUser(input: {
  id: string
  email: string
  name: string
  passwordHash: string | null
  isAgent?: boolean
  isAdmin?: boolean
}): void {
  getDb()
    .prepare(
      "INSERT INTO users (id, email, name, password_hash, is_agent, is_admin, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
    )
    .run(
      input.id,
      input.email,
      input.name,
      input.passwordHash,
      input.isAgent ? 1 : 0,
      input.isAdmin ? 1 : 0,
      nowIso()
    )
}

export function listUsers(): UserRow[] {
  return all<UserRow>("SELECT * FROM users ORDER BY is_agent, name")
}

export function setUserActive(id: string, active: boolean): void {
  getDb().prepare("UPDATE users SET active = ? WHERE id = ?").run(active ? 1 : 0, id)
}

export function setUserAdmin(id: string, isAdmin: boolean): void {
  getDb().prepare("UPDATE users SET is_admin = ? WHERE id = ?").run(isAdmin ? 1 : 0, id)
}

export function createGroup(id: string, name: string): void {
  getDb().prepare("INSERT INTO groups (id, name, created_at) VALUES (?, ?, ?)").run(id, name, nowIso())
}

export function getGroup(id: string): GroupRow | undefined {
  return one<GroupRow>("SELECT * FROM groups WHERE id = ?", id)
}

export function listGroups(): GroupRow[] {
  return all<GroupRow>("SELECT * FROM groups ORDER BY name")
}

export function addGroupMember(groupId: string, userId: string): void {
  getDb()
    .prepare("INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)")
    .run(groupId, userId)
}

export function removeGroupMember(groupId: string, userId: string): void {
  getDb().prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?").run(groupId, userId)
}

export function listGroupMembers(groupId: string): UserRow[] {
  return all<UserRow>(
    "SELECT u.* FROM users u JOIN group_members m ON m.user_id = u.id WHERE m.group_id = ? ORDER BY u.name",
    groupId
  )
}

export function listUserGroups(userId: string): GroupRow[] {
  return all<GroupRow>(
    "SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY g.name",
    userId
  )
}

export function listWorkspaceAdmins(workspaceId: string): UserRow[] {
  return all<UserRow>(
    "SELECT u.* FROM users u JOIN workspace_admins a ON a.user_id = u.id WHERE a.workspace_id = ? ORDER BY u.name",
    workspaceId
  )
}

export function isWorkspaceAdmin(workspaceId: string, userId: string): boolean {
  return Boolean(
    one<{ present: number }>(
      "SELECT 1 AS present FROM workspace_admins WHERE workspace_id = ? AND user_id = ?",
      workspaceId,
      userId
    )
  )
}

export function addWorkspaceAdmin(workspaceId: string, userId: string): void {
  getDb()
    .prepare("INSERT OR IGNORE INTO workspace_admins (workspace_id, user_id) VALUES (?, ?)")
    .run(workspaceId, userId)
}

export function removeWorkspaceAdmin(workspaceId: string, userId: string): void {
  getDb()
    .prepare("DELETE FROM workspace_admins WHERE workspace_id = ? AND user_id = ?")
    .run(workspaceId, userId)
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

export function getAclEntry(itemId: string, principalType: string, principalId: string, capability: string): AclEntryRow | undefined {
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

export function createSessionRow(input: {
  idHash: string
  userId: string
  expiresAt: string
}): void {
  const at = nowIso()
  getDb()
    .prepare("INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)")
    .run(input.idHash, input.userId, at, input.expiresAt, at)
}

export function getSessionRow(idHash: string): SessionRow | undefined {
  return one<SessionRow>("SELECT * FROM sessions WHERE id_hash = ?", idHash)
}

export function touchSession(idHash: string): void {
  getDb().prepare("UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?").run(nowIso(), idHash)
}

export function deleteSession(idHash: string): void {
  getDb().prepare("DELETE FROM sessions WHERE id_hash = ?").run(idHash)
}

export function deleteUserSessions(userId: string): void {
  getDb().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId)
}

export function deleteExpiredSessions(now: string): void {
  getDb().prepare("DELETE FROM sessions WHERE expires_at < ?").run(now)
}

export function createTokenRow(input: {
  id: string
  ownerUserId: string
  name: string
  prefix: string
  tokenHash: string
  scopes: string
  expiresAt: string
  createdBy: string
}): void {
  getDb()
    .prepare(
      `INSERT INTO api_tokens (id, owner_user_id, name, prefix, token_hash, scopes, expires_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.ownerUserId,
      input.name,
      input.prefix,
      input.tokenHash,
      input.scopes,
      input.expiresAt,
      input.createdBy,
      nowIso()
    )
}

export function getTokenByPrefix(prefix: string): TokenRow | undefined {
  return one<TokenRow>("SELECT * FROM api_tokens WHERE prefix = ?", prefix)
}

export function getTokenById(id: string): TokenRow | undefined {
  return one<TokenRow>("SELECT * FROM api_tokens WHERE id = ?", id)
}

export function listTokensForOwner(ownerUserId: string): TokenRow[] {
  return all<TokenRow>(
    "SELECT * FROM api_tokens WHERE owner_user_id = ? ORDER BY created_at DESC",
    ownerUserId
  )
}

export function listAllTokens(): TokenRow[] {
  return all<TokenRow>("SELECT * FROM api_tokens ORDER BY created_at DESC")
}

export function revokeTokenRow(id: string): void {
  getDb().prepare("UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").run(nowIso(), id)
}

export function touchToken(id: string): void {
  getDb().prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(nowIso(), id)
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

export function listAudit(limit = 100): AuditRow[] {
  return all<AuditRow>("SELECT * FROM audit_events ORDER BY id DESC LIMIT ?", limit)
}

export function insertWriteIntent(input: {
  id: string
  requestId: string
  actorId: string
  actorType: string
  source: string
  tokenId?: string | null
  itemId?: string | null
  path?: string | null
  baseRevision?: string | null
  contentHash?: string | null
  idempotencyKey?: string | null
  requestHash?: string | null
}): void {
  getDb()
    .prepare(
      `INSERT INTO write_intents (id, request_id, actor_id, actor_type, source, token_id, item_id, path, base_revision, content_hash, idempotency_key, request_hash, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .run(
      input.id,
      input.requestId,
      input.actorId,
      input.actorType,
      input.source,
      input.tokenId ?? null,
      input.itemId ?? null,
      input.path ?? null,
      input.baseRevision ?? null,
      input.contentHash ?? null,
      input.idempotencyKey ?? null,
      input.requestHash ?? null,
      nowIso()
    )
}

export function findPendingIntentByRequest(requestId: string): WriteIntentRow | undefined {
  return one<WriteIntentRow>(
    "SELECT * FROM write_intents WHERE request_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    requestId
  )
}

export function findPendingIntentForPath(relativePath: string): WriteIntentRow | undefined {
  return one<WriteIntentRow>(
    "SELECT * FROM write_intents WHERE path = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    relativePath
  )
}

export function listPendingIntents(): WriteIntentRow[] {
  return all<WriteIntentRow>("SELECT * FROM write_intents WHERE status = 'pending' ORDER BY created_at")
}

export function markIntentStatus(id: string, status: string): void {
  getDb().prepare("UPDATE write_intents SET status = ? WHERE id = ?").run(status, id)
}

export function deleteIntent(id: string): void {
  getDb().prepare("DELETE FROM write_intents WHERE id = ?").run(id)
}

export function deleteIntentsByRequest(requestId: string): void {
  getDb().prepare("DELETE FROM write_intents WHERE request_id = ?").run(requestId)
}

export function finishPendingWriteRequestsByKey(
  idempotencyKey: string,
  requestHash: string,
  response: unknown
): void {
  getDb()
    .prepare(
      `UPDATE write_requests
       SET status = 'done', response_json = ?, updated_at = ?
       WHERE idempotency_key = ? AND request_hash = ? AND status = 'pending'`
    )
    .run(JSON.stringify(response), nowIso(), idempotencyKey, requestHash)
}

export function deletePendingWriteRequestsByKey(
  idempotencyKey: string,
  requestHash: string
): void {
  getDb()
    .prepare(
      `DELETE FROM write_requests
       WHERE idempotency_key = ? AND request_hash = ? AND status = 'pending'`
    )
    .run(idempotencyKey, requestHash)
}

export type WriteRequestRow = {
  scope_id: string
  idempotency_key: string
  request_hash: string
  status: string
  response_json: string | null
  created_at: string
  updated_at: string
}

export function getWriteRequest(scopeId: string, key: string): WriteRequestRow | undefined {
  return one<WriteRequestRow>(
    "SELECT * FROM write_requests WHERE scope_id = ? AND idempotency_key = ?",
    scopeId,
    key
  )
}

export function beginWriteRequest(scopeId: string, key: string, requestHash: string): void {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO write_requests (scope_id, idempotency_key, request_hash, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?)
       ON CONFLICT(scope_id, idempotency_key) DO NOTHING`
    )
    .run(scopeId, key, requestHash, at, at)
}

export function finishWriteRequest(scopeId: string, key: string, response: unknown): void {
  getDb()
    .prepare(
      "UPDATE write_requests SET status = 'done', response_json = ?, updated_at = ? WHERE scope_id = ? AND idempotency_key = ?"
    )
    .run(JSON.stringify(response), nowIso(), scopeId, key)
}

export function deleteWriteRequest(scopeId: string, key: string): void {
  getDb()
    .prepare("DELETE FROM write_requests WHERE scope_id = ? AND idempotency_key = ?")
    .run(scopeId, key)
}

export function getSearchGeneration(): number {
  const row = one<{ generation: number }>("SELECT generation FROM search_state WHERE id = 1")
  return row?.generation ?? 1
}

export function bumpSearchGeneration(): number {
  const db = getDb()
  db.prepare("UPDATE search_state SET generation = generation + 1 WHERE id = 1").run()
  return getSearchGeneration()
}

export type ProposalStatus =
  | "pending"
  | "approved"
  | "declined"
  | "changes_requested"
  | "superseded"

export type ProposalRow = {
  id: string
  workspace_id: string
  item_id: string
  base_revision: string
  proposed_content: string
  proposed_hash: string
  status: ProposalStatus
  title: string
  reason: string
  assumptions_json: string
  verify_points_json: string
  proposer_user_id: string
  proposer_actor_type: string
  proposer_source: string
  proposer_token_id: string | null
  reviewer_user_id: string | null
  decision_note: string | null
  decided_at: string | null
  published_revision: string | null
  restore_of: string | null
  verification_acknowledged_at: string | null
  created_at: string
  updated_at: string
}

export type RevisionEvidenceRow = {
  id: string
  workspace_id: string
  item_id: string
  revision: string
  proposal_id: string | null
  reason: string
  assumptions_json: string
  verify_points_json: string
  created_by: string
  created_at: string
}

export type ProposalCitationKind = "internal" | "external" | "inferred"
export type ProposalCitationStance = "supports" | "conflicting" | "unverified"

export type ProposalCitationRow = {
  id: string
  proposal_id: string | null
  revision_evidence_id: string | null
  position: number
  kind: ProposalCitationKind
  source_item_id: string | null
  source_revision: string | null
  external_url: string | null
  external_label: string | null
  claim_summary: string | null
  stance: ProposalCitationStance
  hunk_index: number | null
  created_at: string
}

export function insertProposal(input: {
  id: string
  workspaceId: string
  itemId: string
  baseRevision: string
  proposedContent: string
  proposedHash: string
  title: string
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  proposerUserId: string
  proposerActorType: string
  proposerSource: string
  proposerTokenId: string | null
  restoreOf?: string | null
}): void {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO proposals (
         id, workspace_id, item_id, base_revision, proposed_content, proposed_hash,
         status, title, reason, assumptions_json, verify_points_json,
         proposer_user_id, proposer_actor_type, proposer_source, proposer_token_id,
         restore_of, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.workspaceId,
      input.itemId,
      input.baseRevision,
      input.proposedContent,
      input.proposedHash,
      input.title,
      input.reason,
      JSON.stringify(input.assumptions),
      JSON.stringify(input.verifyPoints),
      input.proposerUserId,
      input.proposerActorType,
      input.proposerSource,
      input.proposerTokenId,
      input.restoreOf ?? null,
      at,
      at
    )
}

export function setItemRequireApproval(itemId: string, requireApproval: boolean): void {
  getDb()
    .prepare("UPDATE items SET require_approval = ?, updated_at = ? WHERE id = ?")
    .run(requireApproval ? 1 : 0, nowIso(), itemId)
}

export function listWorkspaceProposals(
  workspaceId: string,
  status?: ProposalStatus
): ProposalRow[] {
  if (status) {
    return all<ProposalRow>(
      "SELECT * FROM proposals WHERE workspace_id = ? AND status = ? ORDER BY created_at DESC",
      workspaceId,
      status
    )
  }
  return all<ProposalRow>(
    "SELECT * FROM proposals WHERE workspace_id = ? ORDER BY created_at DESC",
    workspaceId
  )
}

export function updateProposalDecision(
  id: string,
  input: {
    status: ProposalStatus
    reviewerUserId: string
    decisionNote?: string | null
    publishedRevision?: string | null
    verificationAcknowledgedAt?: string | null
  }
): void {
  const at = nowIso()
  getDb()
    .prepare(
      `UPDATE proposals
       SET status = ?,
           reviewer_user_id = ?,
           decision_note = ?,
           decided_at = ?,
           published_revision = COALESCE(?, published_revision),
           verification_acknowledged_at = COALESCE(?, verification_acknowledged_at),
           updated_at = ?
       WHERE id = ?`
    )
    .run(
      input.status,
      input.reviewerUserId,
      input.decisionNote ?? null,
      at,
      input.publishedRevision ?? null,
      input.verificationAcknowledgedAt ?? null,
      at,
      id
    )
}

export function getProposal(id: string): ProposalRow | undefined {
  return one<ProposalRow>("SELECT * FROM proposals WHERE id = ?", id)
}

export function listItemProposals(itemId: string, status?: ProposalStatus): ProposalRow[] {
  if (status) {
    return all<ProposalRow>(
      "SELECT * FROM proposals WHERE item_id = ? AND status = ? ORDER BY created_at DESC",
      itemId,
      status
    )
  }
  return all<ProposalRow>(
    "SELECT * FROM proposals WHERE item_id = ? ORDER BY created_at DESC",
    itemId
  )
}

export function insertRevisionEvidence(input: {
  id: string
  workspaceId: string
  itemId: string
  revision: string
  proposalId?: string | null
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  createdBy: string
}): void {
  getDb()
    .prepare(
      `INSERT INTO revision_evidence (
         id, workspace_id, item_id, revision, proposal_id,
         reason, assumptions_json, verify_points_json, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.workspaceId,
      input.itemId,
      input.revision,
      input.proposalId ?? null,
      input.reason,
      JSON.stringify(input.assumptions),
      JSON.stringify(input.verifyPoints),
      input.createdBy,
      nowIso()
    )
}

export function getRevisionEvidenceRow(
  itemId: string,
  revision: string
): RevisionEvidenceRow | undefined {
  return one<RevisionEvidenceRow>(
    "SELECT * FROM revision_evidence WHERE item_id = ? AND revision = ?",
    itemId,
    revision
  )
}

export function listRevisionEvidenceForItem(itemId: string): RevisionEvidenceRow[] {
  return all<RevisionEvidenceRow>(
    "SELECT * FROM revision_evidence WHERE item_id = ? ORDER BY created_at DESC",
    itemId
  )
}

export function insertProposalCitations(
  rows: Array<{
    id: string
    proposalId?: string | null
    revisionEvidenceId?: string | null
    position: number
    kind: ProposalCitationKind
    sourceItemId?: string | null
    sourceRevision?: string | null
    externalUrl?: string | null
    externalLabel?: string | null
    claimSummary?: string | null
    stance: ProposalCitationStance
    hunkIndex?: number | null
  }>
): void {
  if (rows.length === 0) return
  const stmt = getDb().prepare(
    `INSERT INTO proposal_citations (
       id, proposal_id, revision_evidence_id, position, kind,
       source_item_id, source_revision, external_url, external_label,
       claim_summary, stance, hunk_index, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
  const at = nowIso()
  for (const row of rows) {
    stmt.run(
      row.id,
      row.proposalId ?? null,
      row.revisionEvidenceId ?? null,
      row.position,
      row.kind,
      row.sourceItemId ?? null,
      row.sourceRevision ?? null,
      row.externalUrl ?? null,
      row.externalLabel ?? null,
      row.claimSummary ?? null,
      row.stance,
      row.hunkIndex ?? null,
      at
    )
  }
}

export function listCitationsByProposal(proposalId: string): ProposalCitationRow[] {
  return all<ProposalCitationRow>(
    "SELECT * FROM proposal_citations WHERE proposal_id = ? ORDER BY position ASC",
    proposalId
  )
}

export function listCitationsByRevisionEvidence(
  revisionEvidenceId: string
): ProposalCitationRow[] {
  return all<ProposalCitationRow>(
    "SELECT * FROM proposal_citations WHERE revision_evidence_id = ? ORDER BY position ASC",
    revisionEvidenceId
  )
}
