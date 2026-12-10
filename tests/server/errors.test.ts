import { describe, expect, it } from "vitest"

import {
  AppError,
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
  ScopeRequiredError,
  UnauthorizedError,
  isAppError,
  publicError,
} from "@/server/errors"

describe("AppError", () => {
  it("stores code, message, status, and details", () => {
    const error = new AppError("teapot", "Short and stout", 418, { hint: "brew" })

    expect(error.code).toBe("teapot")
    expect(error.message).toBe("Short and stout")
    expect(error.status).toBe(418)
    expect(error.details).toEqual({ hint: "brew" })
    expect(isAppError(error)).toBe(true)
  })
})

describe("AppError subclasses", () => {
  it("creates NotFoundError", () => {
    const error = new NotFoundError()

    expect(error.code).toBe("not_found")
    expect(error.status).toBe(404)
    expect(error.message).toBe("Not found")
    expect(error.details).toBeUndefined()
    expect(isAppError(error)).toBe(true)
  })

  it("creates ForbiddenError", () => {
    const error = new ForbiddenError()

    expect(error.code).toBe("forbidden")
    expect(error.status).toBe(403)
    expect(error.message).toBe("Permission denied")
    expect(isAppError(error)).toBe(true)
  })

  it("creates ConflictError with the current revision", () => {
    const error = new ConflictError("abc123")

    expect(error.code).toBe("conflict")
    expect(error.status).toBe(409)
    expect(error.message).toBe("The document changed since it was read")
    expect(error.details).toEqual({ currentRevision: "abc123" })
    expect(new ConflictError("abc123", "Custom message").message).toBe("Custom message")
    expect(isAppError(error)).toBe(true)
  })

  it("creates InvalidInputError with optional details", () => {
    const error = new InvalidInputError("Bad input", { field: "name" })

    expect(error.code).toBe("invalid_input")
    expect(error.status).toBe(400)
    expect(error.message).toBe("Bad input")
    expect(error.details).toEqual({ field: "name" })
    expect(isAppError(error)).toBe(true)
  })

  it("creates UnauthorizedError", () => {
    const error = new UnauthorizedError()

    expect(error.code).toBe("unauthorized")
    expect(error.status).toBe(401)
    expect(error.message).toBe("Authentication required")
    expect(isAppError(error)).toBe(true)
  })

  it("creates ScopeRequiredError with the required scope", () => {
    const error = new ScopeRequiredError("write")

    expect(error.code).toBe("scope_required")
    expect(error.status).toBe(403)
    expect(error.message).toBe("This token needs the write scope")
    expect(error.details).toEqual({ requiredScope: "write" })
    expect(isAppError(error)).toBe(true)
  })
})

describe("isAppError", () => {
  it("returns false for non-AppError values", () => {
    expect(isAppError(new Error("plain"))).toBe(false)
    expect(isAppError("error")).toBe(false)
    expect(isAppError(null)).toBe(false)
    expect(isAppError(undefined)).toBe(false)
    expect(isAppError({ code: "conflict", message: "x", status: 409 })).toBe(false)
  })
})

describe("publicError", () => {
  it("preserves AppError code, message, status, and details", () => {
    const error = new InvalidInputError("Bad input", { field: "name" })

    expect(publicError(error)).toEqual({
      code: "invalid_input",
      message: "Bad input",
      status: 400,
      details: { field: "name" },
    })
  })

  it("preserves conflict details", () => {
    expect(publicError(new ConflictError("abc123"))).toEqual({
      code: "conflict",
      message: "The document changed since it was read",
      status: 409,
      details: { currentRevision: "abc123" },
    })
  })

  it("sanitizes unknown errors without leaking messages", () => {
    expect(publicError(new Error("db path leaked"))).toEqual({
      code: "internal_error",
      message: "Something went wrong",
      status: 500,
    })
  })
})
