import { describe, expect, it } from "vitest"

import {
  displayDocumentTitle,
  extractHeadings,
  folderPathOf,
  formatDateTime,
  formatRelativeTime,
  resolveDocumentTitle,
  slugifyHeading,
  stripMarkdownToPlainText,
  textLanguage,
  versionOrdinal,
} from "@/lib/display"

describe("displayDocumentTitle", () => {
  it("strips .md and title-cases hyphen and underscore names", () => {
    expect(displayDocumentTitle("2026-q4-release.md")).toBe("2026 Q4 Release")
    expect(displayDocumentTitle("team_notes.md")).toBe("Team Notes")
  })

  it("preserves plain names without hyphens or underscores", () => {
    expect(displayDocumentTitle("README")).toBe("README")
    expect(displayDocumentTitle("release notes")).toBe("release notes")
  })

  it("handles a filename that is only the .md extension", () => {
    expect(displayDocumentTitle(".md")).toBe(".md")
  })
})

describe("versionOrdinal", () => {
  it("numbers versions from newest to oldest", () => {
    expect(versionOrdinal(0, 5)).toBe("Version 5")
    expect(versionOrdinal(4, 5)).toBe("Version 1")
  })
})

describe("textLanguage", () => {
  it("detects Persian/Arabic text as fa", () => {
    expect(textLanguage("راهنمای تیم")).toBe("fa")
  })

  it("detects ASCII English as en", () => {
    expect(textLanguage("Team guide")).toBe("en")
  })
})

describe("resolveDocumentTitle", () => {
  it("uses a trimmed title when present", () => {
    expect(resolveDocumentTitle("  My Title  ", "x.md")).toBe("My Title")
  })

  it("falls back to the formatted filename when the title is empty or missing", () => {
    expect(resolveDocumentTitle("", "2026-q4-release.md")).toBe("2026 Q4 Release")
    expect(resolveDocumentTitle("   ", "notes.md")).toBe("notes")
    expect(resolveDocumentTitle(null, "notes.md")).toBe("notes")
    expect(resolveDocumentTitle(undefined, "notes.md")).toBe("notes")
  })
})

describe("stripMarkdownToPlainText", () => {
  it("strips bold, italic, links, and inline code", () => {
    expect(stripMarkdownToPlainText("This is **bold** text")).toBe("This is bold text")
    expect(stripMarkdownToPlainText("This is *italic* text")).toBe("This is italic text")
    expect(stripMarkdownToPlainText("See [Nocs](https://example.com) now")).toBe("See Nocs now")
    expect(stripMarkdownToPlainText("Run `pnpm test` now")).toBe("Run pnpm test now")
  })

  it("strips headings, blockquotes, and bullet list markers", () => {
    expect(stripMarkdownToPlainText("# Heading\n\n## Sub heading")).toBe("Heading Sub heading")
    expect(stripMarkdownToPlainText("> quoted text")).toBe("quoted text")
    expect(stripMarkdownToPlainText("- item one\n- item two")).toBe("item one item two")
    expect(stripMarkdownToPlainText("- [x] done\n- [ ] todo")).toBe("done todo")
  })

  it("strips table pipes and separator rows", () => {
    expect(stripMarkdownToPlainText("Name | Age\n--- | ---\nAda | 36")).toBe("Name Age Ada 36")
  })
})

describe("folderPathOf", () => {
  it("returns an empty string for root files", () => {
    expect(folderPathOf("notes.md")).toBe("")
  })

  it("returns the parent folder path for nested paths", () => {
    expect(folderPathOf("Release Notes/2026/q4.md")).toBe("Release Notes/2026")
  })
})

describe("slugifyHeading", () => {
  it("lowercases and strips punctuation", () => {
    expect(slugifyHeading("Hello, World!")).toBe("hello-world")
  })

  it("collapses whitespace and repeated hyphens", () => {
    expect(slugifyHeading("  Multiple   Spaces  ")).toBe("multiple-spaces")
    expect(slugifyHeading("Duplicated -- Hyphens")).toBe("duplicated-hyphens")
  })

  it("supports Unicode/Persian letters", () => {
    expect(slugifyHeading("راهنمای تیم")).toBe("راهنمای-تیم")
  })

  it("falls back to section for empty or punctuation-only input", () => {
    expect(slugifyHeading("")).toBe("section")
    expect(slugifyHeading("!!!")).toBe("section")
  })
})

describe("extractHeadings", () => {
  it("extracts H2 and H3 only, ignoring H1 and H4", () => {
    const headings = extractHeadings("# Title\n\n## Intro\n\n### Details\n\n#### Deep")
    expect(headings).toEqual([
      { id: "intro", text: "Intro", level: 2 },
      { id: "details", text: "Details", level: 3 },
    ])
  })

  it("ignores headings inside backtick and tilde fenced code blocks", () => {
    const headings = extractHeadings(
      "## Before\n\n```ts\n## Inside backtick\n```\n\n## After\n\n~~~\n### Inside tilde\n~~~\n\n### End"
    )
    expect(headings).toEqual([
      { id: "before", text: "Before", level: 2 },
      { id: "after", text: "After", level: 2 },
      { id: "end", text: "End", level: 3 },
    ])
  })

  it("deduplicates repeated headings with -2 and -3 suffixes", () => {
    expect(extractHeadings("## Repeat\n\n### Repeat\n\n## Repeat")).toEqual([
      { id: "repeat", text: "Repeat", level: 2 },
      { id: "repeat-2", text: "Repeat", level: 3 },
      { id: "repeat-3", text: "Repeat", level: 2 },
    ])
  })
})

describe("formatRelativeTime and formatDateTime", () => {
  it("returns an empty string for invalid date strings", () => {
    expect(formatRelativeTime("not-a-date")).toBe("")
    expect(formatDateTime("not-a-date")).toBe("")
  })

  it("returns just now for the current time", () => {
    expect(formatRelativeTime(new Date().toISOString())).toBe("just now")
  })
})
