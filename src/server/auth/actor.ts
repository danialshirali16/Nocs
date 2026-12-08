import type { TokenRow, UserRow } from "@/server/db/repo"
import { UnauthorizedError } from "@/server/errors"

export type ActorSource = "web" | "mcp"

export type Actor = {
  userId: string
  user: UserRow
  source: ActorSource
  tokenId?: string
  tokenScopes?: string[]
}

export function actorFromUser(
  user: UserRow,
  source: ActorSource,
  token?: Pick<TokenRow, "id" | "scopes">
): Actor {
  return {
    userId: user.id,
    user,
    source,
    tokenId: token?.id,
    tokenScopes: token ? token.scopes.split(",").map((value) => value.trim()) : undefined,
  }
}

export function assertActiveActor(actor: Actor): void {
  if (!actor.user.active) throw new UnauthorizedError("Account inactive")
}

export function actorLabel(actor: Actor): string {
  return actor.user.is_agent ? `agent:${actor.user.name}` : `user:${actor.user.name}`
}
