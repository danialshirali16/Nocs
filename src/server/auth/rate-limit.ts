import { config } from "@/server/config"
import { AppError } from "@/server/errors"

type Entry = {
  count: number
  resetAt: number
}

type RateGlobals = typeof globalThis & {
  __nocsLoginAttempts?: Map<string, Entry>
}

const globals = globalThis as RateGlobals

function attempts(): Map<string, Entry> {
  globals.__nocsLoginAttempts ??= new Map()
  return globals.__nocsLoginAttempts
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

function pruneExpired(map: Map<string, Entry>, now: number): void {
  if (map.size < 500) return
  for (const [key, entry] of map) {
    if (now >= entry.resetAt) map.delete(key)
  }
}

export function recordLoginFailure(key: string): void {
  const now = Date.now()
  const map = attempts()
  pruneExpired(map, now)
  const entry = map.get(key)
  if (!entry || now >= entry.resetAt) {
    map.set(key, {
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
