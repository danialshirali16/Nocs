import { describe, expect, it } from "vitest"

import { checkMarkdownFidelity } from "@/lib/markdown-fidelity"

describe("checkMarkdownFidelity", () => {
  it("accepts standard Markdown that round-trips cleanly", () => {
    const document = [
      "# Title",
      "",
      "A paragraph with **bold** and *italic* text.",
      "",
      "- bullet one",
      "- bullet two",
      "",
      "1. first",
      "2. second",
      "",
      "```ts",
      "const value = 1",
      "```",
      "",
      "> A quote",
    ].join("\n")

    const result = checkMarkdownFidelity(document)
    expect(result.ok).toBe(true)
    expect(result.serialized).toBeTypeOf("string")
  })

  it("accepts each standard construct on its own", () => {
    for (const markdown of [
      "# Title",
      "Just a paragraph.",
      "Some **bold** and *italic* text.",
      "- one\n- two",
      "1. first\n2. second",
      "```ts\nconst value = 1\n```",
      "> A quote",
    ]) {
      expect(checkMarkdownFidelity(markdown).ok, markdown).toBe(true)
    }
  })

  it("rejects raw inline or block HTML", () => {
    const result = checkMarkdownFidelity("<div>hello</div>")
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/inline or block HTML/i)
  })

  it("rejects YAML frontmatter", () => {
    const result = checkMarkdownFidelity("---\ntitle: Demo\n---\n\nBody")
    expect(result.ok).toBe(false)
    expect(result.reason?.toLowerCase()).toContain("frontmatter")
  })

  it("rejects reference-style links", () => {
    const result = checkMarkdownFidelity("[Nocs][1]\n\n[1]: https://example.com")
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/reference-style links/i)
  })
})
