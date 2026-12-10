import { getDb, nowIso } from "@/server/db/client"
import { all, one } from "@/server/db/repos/query"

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
