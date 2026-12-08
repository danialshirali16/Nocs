import { cookies } from "next/headers"

import { destroySession } from "@/server/auth/session"
import { config } from "@/server/config"
import { assertSameOrigin, errorResponse, jsonResponse } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request)
    const store = await cookies()
    destroySession(store.get(config.cookieName)?.value)
    store.delete(config.cookieName)
    return jsonResponse({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
