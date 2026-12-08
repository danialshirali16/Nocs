import { createHash, randomBytes } from "node:crypto"

import { config } from "@/server/config"
import {
  createSessionRow,
  deleteExpiredSessions,
  deleteSession,
  getSessionRow,
  getUserById,
  touchSession,
  type UserRow,
} from "@/server/db/repo"
import { UnauthorizedError } from "@/server/errors"

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex")
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = randomBytes(32).toString("base64url")
  const expiresAt = new Date(Date.now() + config.sessionDays * 86_400_000).toISOString()
  deleteExpiredSessions(new Date().toISOString())
  createSessionRow({ idHash: hashSessionToken(token), userId, expiresAt })
  return { token, expiresAt }
}

export function resolveSession(token: string | undefined | null): UserRow | null {
  if (!token) return null
  const hash = hashSessionToken(token)
  const row = getSessionRow(hash)
  if (!row) return null
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    deleteSession(hash)
    return null
  }
  const user = getUserById(row.user_id)
  if (!user || !user.active) {
    deleteSession(hash)
    return null
  }
  touchSession(hash)
  return user
}

export function destroySession(token: string | undefined | null): void {
  if (!token) return
  deleteSession(hashSessionToken(token))
}

export function requireSessionUser(token: string | undefined | null): UserRow {
  const user = resolveSession(token)
  if (!user) throw new UnauthorizedError()
  return user
}
