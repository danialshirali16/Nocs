import { actorFromCookie } from "@/server/auth/current"
import { revokeApiToken } from "@/server/admin"
import { assertSameOrigin, errorResponse, jsonResponse } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  try {
    assertSameOrigin(request)
    const actor = await actorFromCookie()
    const { id } = await params
    revokeApiToken(actor, id)
    return jsonResponse({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
