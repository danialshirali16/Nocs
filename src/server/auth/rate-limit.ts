import { config } from "@/server/config"
import { AppError } from "@/server/errors"

type Entry = {
  count: number
  resetAt: number
}

type RateGlobals = typeof globalThis & {
  __folioLoginAttempts?: Map<string, Entry>
}

const globals = globalThis as RateGlobals

function attempts(): Map<string, Entry> {
  globals.__folioLoginAttempts ??= new Map()
  return globals.__folioLoginAttempts
}

export function loginKey(ip: string, email: string): string {
  return `${ip}|${email.toLowerCase()}`
}

export function assertLoginAllowed(key: string): void {
  const entry = attempts().get(key)
  if (!entry) return
  if (Date.now() >= entry.resetAt) {
    attempts().delete(key)
    return
  }
  if (entry.count >= config.loginMaxAttempts) {
    throw new AppError("rate_limited", "Too many sign-in attempts; try again later", 429)
  }
}

export function recordLoginFailure(key: string): void {
  const now = Date.now()
  const entry = attempts().get(key)
  if (!entry || now >= entry.resetAt) {
    attempts().set(key, {
      count: 1,
      resetAt: now + config.loginWindowMinutes * 60_000,
    })
    return
  }
  entry.count += 1
}

export function clearLoginFailures(key: string): void {
  attempts().delete(key)
}
