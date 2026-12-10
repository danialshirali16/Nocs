import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  assertLoginAllowed,
  clearLoginFailures,
  loginKey,
  recordLoginFailure,
} from "@/server/auth/rate-limit"
import { config } from "@/server/config"
import { AppError } from "@/server/errors"

type RateLimitEntry = { count: number; resetAt: number }

type RateLimitGlobals = typeof globalThis & {
  __nocsLoginAttempts?: Map<string, RateLimitEntry>
}

function resetRateLimits(): void {
  delete (globalThis as RateLimitGlobals).__nocsLoginAttempts
}

function captureError(fn: () => void): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error("Expected the function to throw")
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
  resetRateLimits()
})

afterEach(() => {
  vi.useRealTimers()
  resetRateLimits()
})

describe("loginKey", () => {
  it("normalizes the email to lowercase", () => {
    expect(loginKey("1.2.3.4", "User@Example.com")).toBe(loginKey("1.2.3.4", "user@example.com"))
    expect(loginKey("1.2.3.4", "User@Example.com")).toBe("1.2.3.4|user@example.com")
  })
})

describe("login rate limiting", () => {
  it("allows attempts below the limit and rejects once the limit is reached", () => {
    const key = loginKey("203.0.113.5", "user@example.com")

    for (let attempt = 1; attempt < config.loginMaxAttempts; attempt += 1) {
      recordLoginFailure(key)
      expect(() => assertLoginAllowed(key)).not.toThrow()
    }

    recordLoginFailure(key)
    const error = captureError(() => assertLoginAllowed(key))
    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe("rate_limited")
    expect(error.status).toBe(429)
  })

  it("allows attempts again after the login window elapses", () => {
    const key = loginKey("203.0.113.6", "user@example.com")

    for (let attempt = 0; attempt < config.loginMaxAttempts; attempt += 1) {
      recordLoginFailure(key)
    }
    expect(() => assertLoginAllowed(key)).toThrow(AppError)

    vi.advanceTimersByTime(config.loginWindowMinutes * 60_000)
    expect(() => assertLoginAllowed(key)).not.toThrow()
  })

  it("resets the failure counter when failures are cleared", () => {
    const key = loginKey("203.0.113.7", "user@example.com")

    for (let attempt = 0; attempt < config.loginMaxAttempts; attempt += 1) {
      recordLoginFailure(key)
    }
    expect(() => assertLoginAllowed(key)).toThrow(AppError)

    clearLoginFailures(key)
    expect(() => assertLoginAllowed(key)).not.toThrow()

    recordLoginFailure(key)
    expect(() => assertLoginAllowed(key)).not.toThrow()
  })
})

describe("expired entry pruning", () => {
  it("prunes expired entries once the map reaches 500 entries", () => {
    const globals = globalThis as RateLimitGlobals
    const now = Date.now()
    const map = new Map<string, RateLimitEntry>()
    for (let index = 0; index < 500; index += 1) {
      map.set(`expired-${index}`, { count: 1, resetAt: now - 1 })
    }
    globals.__nocsLoginAttempts = map

    recordLoginFailure("fresh-key")

    expect(globals.__nocsLoginAttempts?.has("fresh-key")).toBe(true)
    expect(globals.__nocsLoginAttempts?.size).toBe(1)
  })

  it("keeps expired entries below the pruning threshold", () => {
    const globals = globalThis as RateLimitGlobals
    const now = Date.now()
    const map = new Map<string, RateLimitEntry>()
    for (let index = 0; index < 499; index += 1) {
      map.set(`expired-${index}`, { count: 1, resetAt: now - 1 })
    }
    globals.__nocsLoginAttempts = map

    recordLoginFailure("fresh-key")

    expect(globals.__nocsLoginAttempts?.size).toBe(500)
  })
})
