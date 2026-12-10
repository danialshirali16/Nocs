import { describe, expect, it } from "vitest"

import {
  assertSafeRelativePath,
  documentTitleFromName,
  joinPath,
  normalizeName,
  pathKeyFor,
  pathKeyOf,
  titleFromMarkdown,
} from "@/server/documents/paths"
import { InvalidInputError } from "@/server/errors"

describe("normalizeName", () => {
  it("appends .md to document names without double-appending", () => {
    expect(normalizeName("notes", "document")).toEqual({ name: "notes.md", title: "notes" })
    expect(normalizeName("notes.md", "document")).toEqual({ name: "notes.md", title: "notes" })
    expect(normalizeName("notes.MD", "document")).toEqual({ name: "notes.MD", title: "notes" })
  })

  it("keeps folder names without appending .md", () => {
    expect(normalizeName("Notes", "folder")).toEqual({ name: "Notes", title: "Notes" })
    expect(normalizeName("guide.md", "folder")).toEqual({ name: "guide.md", title: "guide.md" })
  })

  it("trims and NFC-normalizes names", () => {
    expect(normalizeName("  Report  ", "document")).toEqual({ name: "Report.md", title: "Report" })
    expect(normalizeName("café", "document")).toEqual({ name: "café.md", title: "café" })
  })

  it("rejects empty names and names over 120 characters", () => {
    expect(() => normalizeName("", "document")).toThrow(InvalidInputError)
    expect(() => normalizeName("   ", "document")).toThrow("Name is required")
    expect(() => normalizeName("a".repeat(121), "document")).toThrow(
      "Name is too long (max 120 characters)"
    )
    expect(normalizeName("a".repeat(120), "document").name).toBe(`${"a".repeat(120)}.md`)
  })

  it("rejects control characters and slashes", () => {
    expect(() => normalizeName("bad\u0000name", "document")).toThrow(InvalidInputError)
    expect(() => normalizeName("a/b", "document")).toThrow("Name cannot contain slashes")
    expect(() => normalizeName("a\\b", "document")).toThrow("Name cannot contain slashes")
  })

  it("rejects dot names, leading dots, and trailing dots or spaces", () => {
    expect(() => normalizeName(".", "document")).toThrow(InvalidInputError)
    expect(() => normalizeName("..", "document")).toThrow("Name cannot contain ..")
    expect(() => normalizeName("a..b", "document")).toThrow("Name cannot contain ..")
    expect(() => normalizeName(".hidden", "document")).toThrow("Name cannot start with a dot")
    expect(() => normalizeName("report.", "document")).toThrow(
      "Name cannot end with a dot or space"
    )
    expect(() => normalizeName("report. ", "document")).toThrow(
      "Name cannot end with a dot or space"
    )
  })

  it("rejects reserved names", () => {
    for (const name of ["CON", "nul.md", "COM1", "node_modules"]) {
      expect(() => normalizeName(name, "document")).toThrow(InvalidInputError)
      expect(() => normalizeName(name, "document")).toThrow("That name is reserved")
    }
  })
})

describe("path keys", () => {
  it("lowercases and NFC-normalizes path keys", () => {
    expect(pathKeyOf("Café")).toBe("café")
    expect(pathKeyOf("café")).toBe("café")
    expect(pathKeyOf("Release Notes")).toBe("release notes")
  })

  it("joins parent paths and names", () => {
    expect(joinPath("", "notes.md")).toBe("notes.md")
    expect(joinPath("Release Notes", "notes.md")).toBe("Release Notes/notes.md")
  })

  it("builds lowercased NFC path keys for nested items", () => {
    expect(pathKeyFor("", "Notes.md")).toBe("notes.md")
    expect(pathKeyFor("Release Notes", "Q4 Plan.md")).toBe("release notes/q4 plan.md")
    expect(pathKeyFor("Café", "Résumé.MD")).toBe("café/résumé.md")
  })
})

describe("assertSafeRelativePath", () => {
  it("splits safe relative paths", () => {
    expect(assertSafeRelativePath("Release Notes/2026/q4.md")).toEqual([
      "Release Notes",
      "2026",
      "q4.md",
    ])
  })

  it("normalizes backslashes and ignores empty segments", () => {
    expect(assertSafeRelativePath("Release Notes\\2026\\q4.md")).toEqual([
      "Release Notes",
      "2026",
      "q4.md",
    ])
    expect(assertSafeRelativePath("/foo/bar/")).toEqual(["foo", "bar"])
  })

  it("rejects empty paths", () => {
    expect(() => assertSafeRelativePath("")).toThrow(InvalidInputError)
    expect(() => assertSafeRelativePath("///")).toThrow("Empty path")
  })

  it("rejects traversal, hidden, and temporary segments", () => {
    expect(() => assertSafeRelativePath("a/../b")).toThrow("Invalid path segment")
    expect(() => assertSafeRelativePath("a/./b")).toThrow("Invalid path segment")
    expect(() => assertSafeRelativePath(".git/config")).toThrow("Hidden paths are not allowed")
    expect(() => assertSafeRelativePath(".nocs-tmp-abc/file.md")).toThrow(InvalidInputError)
  })

  it("rejects control characters in segments", () => {
    expect(() => assertSafeRelativePath("a/\u0000b")).toThrow("Invalid path segment")
  })
})

describe("documentTitleFromName", () => {
  it("strips the .md extension case-insensitively", () => {
    expect(documentTitleFromName("notes.md")).toBe("notes")
    expect(documentTitleFromName("notes.MD")).toBe("notes")
    expect(documentTitleFromName("notes")).toBe("notes")
  })
})

describe("titleFromMarkdown", () => {
  it("uses the first H1 heading as the title", () => {
    expect(titleFromMarkdown("# My Title\n\nBody", "fallback")).toBe("My Title")
    expect(titleFromMarkdown("intro\n# Real Title\nbody", "fallback")).toBe("Real Title")
    expect(titleFromMarkdown("#   Spaced   \n", "fallback")).toBe("Spaced")
  })

  it("falls back to the filename title when no H1 heading exists", () => {
    expect(titleFromMarkdown("Body only", "fallback")).toBe("fallback")
    expect(titleFromMarkdown("## Sub heading", "fallback")).toBe("fallback")
  })
})
