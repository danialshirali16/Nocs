import { describe, expect, it } from "vitest"

import { normalizeSearchText } from "@/server/search/index"

describe("normalizeSearchText", () => {
  it("collapses whitespace and trims leading and trailing spaces", () => {
    expect(normalizeSearchText("  hello   world\t\nagain  ")).toBe("hello world again")
    expect(normalizeSearchText("")).toBe("")
  })

  it("converts Arabic yeh and kaf to their Persian forms", () => {
    expect(normalizeSearchText("ي")).toBe("ی")
    expect(normalizeSearchText("ك")).toBe("ک")
    expect(normalizeSearchText("يك")).toBe("یک")
  })

  it("replaces ZWNJ with a space", () => {
    expect(normalizeSearchText("می‌شود")).toBe("می شود")
  })

  it("normalizes decomposed Unicode to NFC", () => {
    expect(normalizeSearchText("é")).toBe("é")
    expect(normalizeSearchText("é")).toBe(normalizeSearchText("é"))
  })

  it("applies character and whitespace normalization together", () => {
    expect(normalizeSearchText("  ي‌ك  ")).toBe("ی ک")
  })
})
