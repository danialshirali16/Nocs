import { describe, expect, it } from "vitest"

import { config } from "@/server/config"
import { AppError, ConflictError } from "@/server/errors"
import { assertSameOrigin, errorResponse, jsonResponse, noStore } from "@/server/http"

function captureError(fn: () => void): AppError {
  try {
    fn()
  } catch (error) {
    return error as AppError
  }
  throw new Error("Expected the function to throw")
}

describe("assertSameOrigin", () => {
  it("allows requests without an Origin header", () => {
    expect(() => assertSameOrigin(new Request("https://nocs.test/api"))).not.toThrow()
  })

  it("allows requests whose Origin is configured", () => {
    const allowedOrigin = Array.from(config.allowedOrigins)[0]
    if (!allowedOrigin) throw new Error("No allowed origins configured")

    const request = new Request("https://nocs.test/api", {
      headers: { origin: allowedOrigin },
    })
    expect(() => assertSameOrigin(request)).not.toThrow()
  })

  it("rejects disallowed origins", () => {
    const request = new Request("https://nocs.test/api", {
      headers: { origin: "https://evil.example" },
    })

    const error = captureError(() => assertSameOrigin(request))
    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe("forbidden_origin")
    expect(error.status).toBe(403)
  })
})

describe("noStore", () => {
  it("sets private no-store caching and preserves custom headers", () => {
    const headers = noStore({ "x-custom": "kept" })

    expect(headers.get("cache-control")).toBe("private, no-store")
    expect(headers.get("vary")).toBe("Cookie, Authorization")
    expect(headers.get("x-custom")).toBe("kept")
  })
})

describe("jsonResponse", () => {
  it("returns JSON with the requested status and no-store headers", async () => {
    const response = jsonResponse({ ok: true }, 201)

    expect(response.status).toBe(201)
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(response.headers.get("vary")).toBe("Cookie, Authorization")
    expect(response.headers.get("content-type")).toContain("application/json")
    await expect(response.json()).resolves.toEqual({ ok: true })
  })
})

describe("errorResponse", () => {
  it("serializes AppError details and status", async () => {
    const response = errorResponse(new ConflictError("abc123"))

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "conflict",
        message: "The document changed since it was read",
        currentRevision: "abc123",
      },
    })
  })

  it("sanitizes unknown errors", async () => {
    const response = errorResponse(new Error("secret"))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      error: { code: "internal_error", message: "Something went wrong" },
    })
  })
})
