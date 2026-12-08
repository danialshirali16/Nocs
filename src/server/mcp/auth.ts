import type { AuthInfo } from "@modelcontextprotocol/server"

import { actorFromUser, type Actor } from "@/server/auth/actor"
import { verifyBearerToken } from "@/server/auth/tokens"
import { config } from "@/server/config"
import { getUserById } from "@/server/db/repo"
import { AppError, UnauthorizedError } from "@/server/errors"

export type McpIdentity = {
  actor: Actor & { tokenId: string; tokenScopes: string[] }
  authInfo: AuthInfo
}

export function assertRequestBoundary(request: Request): void {
  const origin = request.headers.get("origin")
  if (origin && !config.allowedOrigins.has(origin)) {
    throw new AppError("forbidden_origin", "Origin is not allowed", 403)
  }
  const host = request.headers.get("host")
  if (host && !config.allowedHosts.has(host)) {
    throw new AppError("forbidden_host", "Host is not allowed", 403)
  }
}

export function authenticateMcpRequest(request: Request): McpIdentity {
  const header = request.headers.get("authorization")
  if (!header) throw new UnauthorizedError("A Bearer token is required")
  const [scheme, raw] = header.split(/\s+/, 2)
  if (scheme?.toLowerCase() !== "bearer" || !raw) {
    throw new UnauthorizedError("A Bearer token is required")
  }
  const { token, user } = verifyBearerToken(raw)
  const actor = actorFromUser(user, "mcp", token)
  const scopes = token.scopes.split(",").map((scope) => scope.trim())
  const authInfo: AuthInfo = {
    token: token.id,
    clientId: user.id,
    scopes,
    expiresAt: Math.floor(new Date(token.expires_at).getTime() / 1000),
    extra: {
      userId: user.id,
      tokenId: token.id,
      actorType: user.is_agent ? "agent" : "user",
    },
  }
  return { actor: { ...actor, tokenId: token.id, tokenScopes: scopes }, authInfo }
}

export function actorFromAuthInfo(authInfo: AuthInfo | undefined): Actor & {
  tokenId: string
  tokenScopes: string[]
} {
  const extra = (authInfo?.extra ?? {}) as { userId?: string; tokenId?: string }
  if (!authInfo || !extra.userId || !extra.tokenId) throw new UnauthorizedError()
  const user = getUserById(extra.userId)
  if (!user || !user.active) throw new UnauthorizedError()
  const scopes = authInfo.scopes ?? []
  return {
    ...actorFromUser(user, "mcp"),
    tokenId: extra.tokenId,
    tokenScopes: scopes,
  }
}
