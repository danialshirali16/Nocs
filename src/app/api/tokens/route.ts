import { z } from "zod"

import { actorFromCookie } from "@/server/auth/current"
import { listTokensForOwner } from "@/server/db/repo"
import { mintToken } from "@/server/admin"
import { assertSameOrigin, errorResponse, jsonResponse } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  scope: z.enum(["read", "write"]).default("read"),
  days: z.number().int().min(1).max(365),
  ownerUserId: z.string().uuid().optional(),
  draftFolderId: z.string().uuid().optional(),
})

export async function GET(): Promise<Response> {
  try {
    const actor = await actorFromCookie()
    const tokens = listTokensForOwner(actor.userId).map((token) => ({
      id: token.id,
      name: token.name,
      prefix: token.prefix,
      scopes: token.scopes,
      expiresAt: token.expires_at,
      revokedAt: token.revoked_at,
      lastUsedAt: token.last_used_at,
      createdAt: token.created_at,
      ownerUserId: token.owner_user_id,
    }))
    return jsonResponse({ tokens })
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request)
    const actor = await actorFromCookie()
    const parsed = schema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return jsonResponse(
        { error: { code: "invalid_input", message: "Name, scope (read/write) and days are required" } },
        400
      )
    }
    const result = mintToken(actor, {
      ownerUserId: parsed.data.ownerUserId ?? actor.userId,
      name: parsed.data.name,
      scope: parsed.data.scope,
      days: parsed.data.days,
      draftFolderId: parsed.data.draftFolderId,
    })
    return jsonResponse(
      {
        token: result.raw,
        id: result.id,
        scope: result.scope,
        expiresAt: result.expiresAt,
        ...(result.draftFolderId ? { draftFolderId: result.draftFolderId } : {}),
      },
      201
    )
  } catch (error) {
    return errorResponse(error)
  }
}
