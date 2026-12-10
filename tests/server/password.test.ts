import { describe, expect, it } from "vitest"

import { hashPassword, verifyPassword } from "@/server/auth/password"

describe("hashPassword", () => {
  it("creates a six-part scrypt hash with a unique salt", async () => {
    const first = await hashPassword("secret-123")
    const second = await hashPassword("secret-123")

    const parts = first.split("$")
    expect(parts).toHaveLength(6)
    expect(parts[0]).toBe("scrypt")
    expect(parts[1]).toBe("16384")
    expect(parts[2]).toBe("8")
    expect(parts[3]).toBe("1")
    expect(parts[4]).toBeTruthy()
    expect(parts[5]).toBeTruthy()
    expect(first).not.toBe(second)
  })
})

describe("verifyPassword", () => {
  it("accepts the correct password and rejects a wrong one", async () => {
    const hash = await hashPassword("secret-123")

    await expect(verifyPassword("secret-123", hash)).resolves.toBe(true)
    await expect(verifyPassword("wrong", hash)).resolves.toBe(false)
  })

  it("returns false without throwing for missing or malformed hashes", async () => {
    const hash = await hashPassword("secret-123")

    await expect(verifyPassword("x", null)).resolves.toBe(false)
    await expect(verifyPassword("x", "")).resolves.toBe(false)
    await expect(verifyPassword("x", "bcrypt$1$2$3$4$5")).resolves.toBe(false)
    await expect(verifyPassword("x", "scrypt$abc$8$1$aa$bb")).resolves.toBe(false)
    await expect(verifyPassword("x", "scrypt$16384$8$1")).resolves.toBe(false)
    await expect(verifyPassword("x", "scrypt")).resolves.toBe(false)
    await expect(verifyPassword("secret-123", hash.slice(0, 25))).resolves.toBe(false)
  })
})
