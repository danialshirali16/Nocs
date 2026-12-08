import { z } from "zod"

import { verifyPassword } from "@/server/auth/password"
import {
  assertLoginAllowed,
  clearLoginFailures,
  loginKey,
  recordLoginFailure,
} from "@/server/auth/rate-limit"
import { createSession } from "@/server/auth/session"
import { setSessionCookie } from "@/server/auth/current"
import { getUserByEmail, insertAudit } from "@/server/db/repo"
import { assertSameOrigin, errorResponse, jsonResponse } from "@/server/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({
  email: z.string().trim().min(1).max(320),
  password: z.string().min(1).max(1000),
})

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request)
    const parsed = schema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return jsonResponse(
        { error: { code: "invalid_input", message: "Enter an email address and password" } },
        400
      )
    }
    const email = parsed.data.email.toLowerCase()
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    const key = loginKey(forwarded ?? "local", email)
    assertLoginAllowed(key)

    const user = getUserByEmail(email)
    const valid =
      user &&
      user.active === 1 &&
      user.is_agent === 0 &&
      (await verifyPassword(parsed.data.password, user.password_hash))
    if (!valid) {
      recordLoginFailure(key)
      insertAudit({
        actorUserId: user?.id ?? null,
        actorType: "user",
        action: "auth.login.failed",
        targetType: "user",
        targetId: user?.id ?? null,
      })
      return jsonResponse(
        { error: { code: "invalid_credentials", message: "Incorrect email or password" } },
        401
      )
    }

    clearLoginFailures(key)
    const session = createSession(user.id)
    await setSessionCookie(session.token, session.expiresAt)
    insertAudit({
      actorUserId: user.id,
      actorType: "user",
      action: "auth.login",
      targetType: "user",
      targetId: user.id,
    })
    return jsonResponse({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        isAdmin: Boolean(user.is_admin),
        isAgent: Boolean(user.is_agent),
      },
    })
  } catch (error) {
    return errorResponse(error)
  }
}
