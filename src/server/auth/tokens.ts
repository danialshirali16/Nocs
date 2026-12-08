import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"

import {
  createTokenRow,
  getTokenByPrefix,
  getUserById,
  revokeTokenRow,
  touchToken,
  type TokenRow,
  type UserRow,
} from "@/server/db/repo"
import { UnauthorizedError } from "@/server/errors"

const TOKEN_PATTERN = /^nocs_([A-Za-z0-9_-]{8})_([A-Za-z0-9_-]{43})$/

export function hashTokenSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex")
}

export function generateToken(): {
  raw: string
  prefix: string
  secretHash: string
  id: string
} {
  const prefix = randomBytes(6).toString("base64url")
  const secret = randomBytes(32).toString("base64url")
  return {
    raw: `nocs_${prefix}_${secret}`,
    prefix,
    secretHash: hashTokenSecret(secret),
    id: randomUUID(),
  }
}

export function parseToken(raw: string): { prefix: string; secret: string } | null {
  const match = TOKEN_PATTERN.exec(raw)
  if (!match) return null
  return { prefix: match[1], secret: match[2] }
}

export function hasScope(token: Pick<TokenRow, "scopes">, scope: "read" | "write"): boolean {
  const scopes = token.scopes.split(",").map((value) => value.trim())
  if (scope === "read") return scopes.includes("read") || scopes.includes("write")
  return scopes.includes("write")
}

export function verifyBearerToken(raw: string): { token: TokenRow; user: UserRow } {
  const parsed = parseToken(raw)
  if (!parsed) throw new UnauthorizedError("Invalid token")
  const token = getTokenByPrefix(parsed.prefix)
  if (!token) throw new UnauthorizedError("Invalid token")
  const presented = Buffer.from(hashTokenSecret(parsed.secret), "hex")
  const expected = Buffer.from(token.token_hash, "hex")
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) {
    throw new UnauthorizedError("Invalid token")
  }
  if (token.revoked_at) throw new UnauthorizedError("Token revoked")
  if (new Date(token.expires_at).getTime() <= Date.now()) throw new UnauthorizedError("Token expired")
  const user = getUserById(token.owner_user_id)
  if (!user || !user.active) throw new UnauthorizedError("Account inactive")
  touchToken(token.id)
  return { token, user }
}

export function createApiToken(input: {
  ownerUserId: string
  name: string
  scopes: "read" | "write"
  expiresAt: string
  createdBy: string
}): { raw: string; token: TokenRow } {
  const generated = generateToken()
  const scopes = input.scopes === "write" ? "read,write" : "read"
  createTokenRow({
    id: generated.id,
    ownerUserId: input.ownerUserId,
    name: input.name,
    prefix: generated.prefix,
    tokenHash: generated.secretHash,
    scopes,
    expiresAt: input.expiresAt,
    createdBy: input.createdBy,
  })
  const token = getTokenByPrefix(generated.prefix)
  if (!token) throw new Error("Token insert failed")
  return { raw: generated.raw, token }
}

export function revokeToken(id: string): void {
  revokeTokenRow(id)
}
