import { describe, expect, it } from "vitest"

import { diffLines } from "@/lib/text-diff"

describe("diffLines", () => {
  it("reports identical multi-line text with no changes", () => {
    const diff = diffLines("alpha\nbeta\ngamma", "alpha\nbeta\ngamma")

    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(0)
    expect(diff.approximate).toBe(false)
    expect(diff.lines.every((line) => line.kind === "same")).toBe(true)
    expect(diff.lines.map((line) => line.text)).toEqual(["alpha", "beta", "gamma"])
    expect(diff.lines.map((line) => [line.oldNumber, line.newNumber])).toEqual([
      [1, 1],
      [2, 2],
      [3, 3],
    ])
  })

  it("numbers inserted lines and leaves oldNumber undefined for additions", () => {
    const diff = diffLines("alpha\ngamma", "alpha\nbeta\ngamma")

    expect(diff.additions).toBe(1)
    expect(diff.deletions).toBe(0)
    expect(diff.approximate).toBe(false)
    expect(diff.lines).toEqual([
      { kind: "same", oldNumber: 1, newNumber: 1, text: "alpha" },
      { kind: "add", newNumber: 2, text: "beta" },
      { kind: "same", oldNumber: 2, newNumber: 3, text: "gamma" },
    ])

    const added = diff.lines.find((line) => line.kind === "add")
    expect(added?.oldNumber).toBeUndefined()
  })

  it("numbers removed lines and leaves newNumber undefined for deletions", () => {
    const diff = diffLines("alpha\nbeta\ngamma", "alpha\ngamma")

    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(1)
    expect(diff.approximate).toBe(false)
    expect(diff.lines).toEqual([
      { kind: "same", oldNumber: 1, newNumber: 1, text: "alpha" },
      { kind: "remove", oldNumber: 2, text: "beta" },
      { kind: "same", oldNumber: 3, newNumber: 2, text: "gamma" },
    ])

    const removed = diff.lines.find((line) => line.kind === "remove")
    expect(removed?.newNumber).toBeUndefined()
  })

  it("keeps unchanged prefix and suffix lines as same during a mid-file replacement", () => {
    const diff = diffLines("one\ntwo\nthree\nfour\nfive", "one\ntwo\nTHREE\nfour\nfive")

    expect(diff.additions).toBe(1)
    expect(diff.deletions).toBe(1)
    expect(diff.lines.map((line) => [line.kind, line.text])).toEqual([
      ["same", "one"],
      ["same", "two"],
      ["remove", "three"],
      ["add", "THREE"],
      ["same", "four"],
      ["same", "five"],
    ])
  })

  it("normalizes CRLF line endings before comparing", () => {
    const diff = diffLines("alpha\r\nbeta\r\ngamma", "alpha\nbeta\ngamma")

    expect(diff.additions).toBe(0)
    expect(diff.deletions).toBe(0)
    expect(diff.approximate).toBe(false)
    expect(diff.lines.every((line) => line.kind === "same")).toBe(true)
    expect(diff.lines.map((line) => line.text)).toEqual(["alpha", "beta", "gamma"])
  })

  it("handles empty before and empty after inputs", () => {
    const emptyBoth = diffLines("", "")
    expect(emptyBoth.additions).toBe(0)
    expect(emptyBoth.deletions).toBe(0)
    expect(emptyBoth.lines).toEqual([{ kind: "same", oldNumber: 1, newNumber: 1, text: "" }])

    const emptyBefore = diffLines("", "alpha")
    expect(emptyBefore.additions).toBe(1)
    expect(emptyBefore.deletions).toBe(1)
    expect(emptyBefore.lines).toEqual([
      { kind: "remove", oldNumber: 1, text: "" },
      { kind: "add", newNumber: 1, text: "alpha" },
    ])

    const emptyAfter = diffLines("alpha", "")
    expect(emptyAfter.additions).toBe(1)
    expect(emptyAfter.deletions).toBe(1)
    expect(emptyAfter.lines).toEqual([
      { kind: "remove", oldNumber: 1, text: "alpha" },
      { kind: "add", newNumber: 1, text: "" },
    ])
  })
})
