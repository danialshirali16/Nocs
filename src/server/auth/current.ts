import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import type { Actor } from "@/server/auth/actor"
import { actorFromUser } from "@/server/auth/actor"
import { resolveSession } from "@/server/auth/session"
import { config } from "@/server/config"
import { UnauthorizedError } from "@/server/errors"
import type { UserRow } from "@/server/db/repo"

export async function currentUser(): Promise<UserRow | null> {
  const store = await cookies()
  return resolveSession(store.get(config.cookieName)?.value)
}

export async function requirePageUser(): Promise<UserRow> {
  const user = await currentUser()
  if (!user) redirect("/login")
  return user
}

export async function pageActor(): Promise<Actor> {
  return actorFromUser(await requirePageUser(), "web")
}

export async function actorFromCookie(): Promise<Actor> {
  const user = await currentUser()
  if (!user) throw new UnauthorizedError()
  return actorFromUser(user, "web")
}

export function sessionCookie(expiresAt: string) {
  return {
    name: config.cookieName,
    options: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: config.cookieSecure,
      path: "/",
      expires: new Date(expiresAt),
    },
  }
}

export async function setSessionCookie(token: string, expiresAt: string): Promise<void> {
  const store = await cookies()
  const { name, options } = sessionCookie(expiresAt)
  store.set(name, token, options)
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies()
  store.delete(config.cookieName)
}
