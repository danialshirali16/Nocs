import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { DraftDiff } from "@/components/editor/draft-diff"
import { DiffView, diffStats } from "@/components/history/diff-view"

const sampleUnifiedDiff = [
  "diff --git a/notes.md b/notes.md",
  "--- a/notes.md",
  "+++ b/notes.md",
  "@@ -1,3 +1,4 @@",
  " line one",
  "-line two",
  "+line two changed",
  "+line three",
  " line four",
].join("\n")

const multiHunkDiff = [
  "@@ -1,2 +1,3 @@",
  " keep",
  "+first add",
  "@@ -10,2 +11,2 @@",
  "-drop",
  "+second add",
].join("\n")

describe("diffStats", () => {
  it("returns zero counts for empty diffs", () => {
    expect(diffStats("")).toEqual({ additions: 0, deletions: 0 })
    expect(diffStats("   \n\n")).toEqual({ additions: 0, deletions: 0 })
  })

  it("counts additions and deletions across multiple hunks", () => {
    expect(diffStats(sampleUnifiedDiff)).toEqual({ additions: 2, deletions: 1 })
    expect(diffStats(multiHunkDiff)).toEqual({ additions: 2, deletions: 1 })
  })

  it("ignores diff, ---, and +++ headers", () => {
    const headersOnly = ["diff --git a/x b/x", "--- a/x", "+++ b/x"].join("\n")

    expect(diffStats(headersOnly)).toEqual({ additions: 0, deletions: 0 })
  })
})

describe("DiffView", () => {
  it("renders the empty state when there is no diff", () => {
    render(<DiffView diff="" />)

    expect(screen.getByText("No changes between these versions.")).toBeTruthy()
  })

  it("renders hunk headers, added lines, removed lines, and technical headers", () => {
    render(<DiffView diff={sampleUnifiedDiff} />)

    expect(screen.getByRole("table", { name: "Unified diff" })).toBeTruthy()
    expect(screen.getByText("Lines 1–4")).toBeTruthy()
    expect(screen.getByText("line two changed")).toBeTruthy()
    expect(screen.getByText("line three")).toBeTruthy()
    expect(screen.getByText("line two")).toBeTruthy()
    expect(screen.getByText("Technical details")).toBeTruthy()
    expect(screen.getByText(/diff --git a\/notes\.md/)).toBeTruthy()
  })
})

describe("DraftDiff", () => {
  it("renders summary counts and added/removed lines", () => {
    render(<DraftDiff latest={"line 1\nline 2"} draft={"line 1\nline 3"} />)

    expect(screen.getByText("Latest saved → your draft")).toBeTruthy()
    expect(screen.getByLabelText("1 added lines, 1 removed lines")).toBeTruthy()
    expect(screen.getByText("+1")).toBeTruthy()
    expect(screen.getByText("−1")).toBeTruthy()
    expect(screen.getByText("line 2")).toBeTruthy()
    expect(screen.getByText("line 3")).toBeTruthy()
    expect(screen.getAllByLabelText("Added line")).toHaveLength(1)
    expect(screen.getAllByLabelText("Removed line")).toHaveLength(1)
  })
})
