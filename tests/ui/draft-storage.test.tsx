import { beforeEach, describe, expect, it } from "vitest"

import {
  clearStoredDraft,
  combineHeadingAndBody,
  hasStoredDraft,
  readDraft,
  splitLeadingHeading,
  writeDraft,
} from "@/components/editor/draft-storage"

beforeEach(() => {
  window.localStorage.clear()
})

describe("draft storage", () => {
  it("writes and reads a draft record", () => {
    writeDraft("doc-1", { markdown: "hello", baseRevision: "rev-1", savedAt: 123 })

    expect(readDraft("doc-1", "rev-2")).toEqual({
      markdown: "hello",
      baseRevision: "rev-1",
      savedAt: 123,
    })
  })

  it("detects drafts that differ from the current content", () => {
    writeDraft("doc-1", { markdown: "hello", baseRevision: "rev-1", savedAt: 123 })

    expect(hasStoredDraft("doc-1", "rev-1", "other")).toBe(true)
    expect(hasStoredDraft("doc-1", "rev-1", "hello")).toBe(false)
    expect(hasStoredDraft("missing", "rev-1", "hello")).toBe(false)
  })

  it("clears current and legacy drafts", () => {
    writeDraft("doc-1", { markdown: "hello", baseRevision: "rev-1", savedAt: 123 })
    window.localStorage.setItem("nocs:draft:doc-1:rev-old", "legacy")

    clearStoredDraft("doc-1")

    expect(readDraft("doc-1", "rev-1")).toBeNull()
    expect(window.localStorage.length).toBe(0)
  })

  it("migrates legacy revision-scoped drafts and removes the legacy keys", () => {
    window.localStorage.setItem("nocs:draft:doc-2:rev-a", "legacy A")
    window.localStorage.setItem("nocs:draft:doc-2:rev-b", "legacy B")

    expect(readDraft("doc-2", "rev-b")).toEqual({
      markdown: "legacy B",
      baseRevision: "rev-b",
      savedAt: 0,
    })
    expect(window.localStorage.length).toBe(0)
  })

  it("falls back to any legacy draft and keeps its revision", () => {
    window.localStorage.setItem("nocs:draft:doc-3:rev-old", "legacy only")

    expect(readDraft("doc-3", "rev-new")).toEqual({
      markdown: "legacy only",
      baseRevision: "rev-old",
      savedAt: 0,
    })
  })

  it("returns null for malformed stored data", () => {
    window.localStorage.setItem("nocs:draft:doc-4", "not json")
    expect(readDraft("doc-4", "rev")).toBeNull()

    window.localStorage.setItem("nocs:draft:doc-5", JSON.stringify({ baseRevision: "x" }))
    expect(readDraft("doc-5", "rev")).toBeNull()
  })
})

describe("splitLeadingHeading", () => {
  it("splits a leading H1 from the body", () => {
    expect(splitLeadingHeading("# Title\n\nBody text")).toEqual({
      hasHeading: true,
      headingText: "Title",
      body: "Body text",
    })
    expect(splitLeadingHeading("# Title")).toEqual({
      hasHeading: true,
      headingText: "Title",
      body: "",
    })
  })

  it("keeps multiline bodies intact", () => {
    expect(splitLeadingHeading("# Title\n\nline one\nline two")).toEqual({
      hasHeading: true,
      headingText: "Title",
      body: "line one\nline two",
    })
  })

  it("trims heading text", () => {
    expect(splitLeadingHeading("#   Spaced Title  \n\nBody")).toEqual({
      hasHeading: true,
      headingText: "Spaced Title",
      body: "Body",
    })
  })

  it("reports missing headings and leaves the content as the body", () => {
    expect(splitLeadingHeading("No heading here")).toEqual({
      hasHeading: false,
      headingText: "",
      body: "No heading here",
    })
    expect(splitLeadingHeading("## Sub\nbody")).toEqual({
      hasHeading: false,
      headingText: "",
      body: "## Sub\nbody",
    })
  })
})

describe("combineHeadingAndBody", () => {
  it("combines a heading and body", () => {
    expect(combineHeadingAndBody("Title", "Body")).toBe("# Title\n\nBody")
    expect(combineHeadingAndBody("Title", "")).toBe("# Title\n")
  })

  it("returns only the body for an empty title", () => {
    expect(combineHeadingAndBody("", "Body")).toBe("Body")
    expect(combineHeadingAndBody("   ", "Body")).toBe("Body")
  })

  it("flattens multiline heading text", () => {
    expect(combineHeadingAndBody("One\nTwo", "Body")).toBe("# One Two\n\nBody")
  })

  it("returns an empty string when both parts are empty", () => {
    expect(combineHeadingAndBody("", "")).toBe("")
  })
})
