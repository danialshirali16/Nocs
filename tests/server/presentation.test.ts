import { describe, expect, it } from "vitest"

import {
  coverClassFor,
  hasPresentation,
  isCoverPresetId,
  isCuratedIconId,
  isIconColorId,
  normalizePresentationInput,
} from "@/lib/presentation"

describe("presentation type guards", () => {
  it("recognizes cover preset ids", () => {
    expect(isCoverPresetId("mint-triangles")).toBe(true)
    expect(isCoverPresetId("charcoal-grain")).toBe(true)
    expect(isCoverPresetId("nope")).toBe(false)
    expect(isCoverPresetId("")).toBe(false)
    expect(isCoverPresetId(null)).toBe(false)
    expect(isCoverPresetId(undefined)).toBe(false)
  })

  it("recognizes curated icon ids", () => {
    expect(isCuratedIconId("file-text")).toBe(true)
    expect(isCuratedIconId("rocket")).toBe(true)
    expect(isCuratedIconId("nope")).toBe(false)
    expect(isCuratedIconId("")).toBe(false)
    expect(isCuratedIconId(null)).toBe(false)
    expect(isCuratedIconId(undefined)).toBe(false)
  })

  it("recognizes icon color ids", () => {
    expect(isIconColorId("emerald")).toBe(true)
    expect(isIconColorId("violet")).toBe(true)
    expect(isIconColorId("pink")).toBe(false)
    expect(isIconColorId("")).toBe(false)
    expect(isIconColorId(null)).toBe(false)
    expect(isIconColorId(undefined)).toBe(false)
  })
})

describe("normalizePresentationInput", () => {
  it("returns null when no presentation fields are provided", () => {
    expect(normalizePresentationInput({})).toEqual({ ok: true, value: null })
    expect(
      normalizePresentationInput({
        coverPreset: null,
        iconKind: null,
        iconValue: null,
        iconColor: null,
      })
    ).toEqual({ ok: true, value: null })
    expect(normalizePresentationInput({ coverPreset: "   " })).toEqual({ ok: true, value: null })
  })

  it("accepts a valid cover preset only", () => {
    expect(normalizePresentationInput({ coverPreset: "mint-triangles" })).toEqual({
      ok: true,
      value: {
        coverPreset: "mint-triangles",
        iconKind: null,
        iconValue: null,
        iconColor: null,
      },
    })
    expect(normalizePresentationInput({ coverPreset: "  sage-grid  " })).toEqual({
      ok: true,
      value: {
        coverPreset: "sage-grid",
        iconKind: null,
        iconValue: null,
        iconColor: null,
      },
    })
  })

  it("accepts a lucide icon with an icon color", () => {
    expect(
      normalizePresentationInput({
        iconKind: "lucide",
        iconValue: "file-text",
        iconColor: "blue",
      })
    ).toEqual({
      ok: true,
      value: {
        coverPreset: null,
        iconKind: "lucide",
        iconValue: "file-text",
        iconColor: "blue",
      },
    })
  })

  it("defaults lucide icons without a color to emerald", () => {
    expect(normalizePresentationInput({ iconKind: "lucide", iconValue: "book-open" })).toEqual({
      ok: true,
      value: {
        coverPreset: null,
        iconKind: "lucide",
        iconValue: "book-open",
        iconColor: "emerald",
      },
    })
  })

  it("accepts a single emoji and normalizes iconColor to null", () => {
    expect(normalizePresentationInput({ iconKind: "emoji", iconValue: "🚀" })).toEqual({
      ok: true,
      value: { coverPreset: null, iconKind: "emoji", iconValue: "🚀", iconColor: null },
    })
    expect(
      normalizePresentationInput({ iconKind: "emoji", iconValue: "🚀", iconColor: "rose" })
    ).toEqual({
      ok: true,
      value: { coverPreset: null, iconKind: "emoji", iconValue: "🚀", iconColor: null },
    })
    expect(normalizePresentationInput({ iconKind: "emoji", iconValue: "👨‍👩‍👧‍👦" })).toEqual({
      ok: true,
      value: { coverPreset: null, iconKind: "emoji", iconValue: "👨‍👩‍👧‍👦", iconColor: null },
    })
  })

  it("rejects an invalid cover preset", () => {
    expect(normalizePresentationInput({ coverPreset: "nope" })).toEqual({
      ok: false,
      message: "Choose one of the built-in cover styles.",
    })
  })

  it("rejects unknown lucide icon ids and invalid colors", () => {
    expect(normalizePresentationInput({ iconKind: "lucide", iconValue: "nope" })).toEqual({
      ok: false,
      message: "Choose one of the supported page icons.",
    })
    expect(
      normalizePresentationInput({ iconKind: "lucide", iconValue: "file-text", iconColor: "pink" })
    ).toEqual({
      ok: false,
      message: "Choose a supported icon color.",
    })
  })

  it("rejects unsupported icon kinds", () => {
    expect(normalizePresentationInput({ iconKind: "svg", iconValue: "file-text" })).toEqual({
      ok: false,
      message: "Unsupported icon type.",
    })
    expect(normalizePresentationInput({ iconValue: "file-text" })).toEqual({
      ok: false,
      message: "Unsupported icon type.",
    })
  })

  it("rejects invalid or oversized emoji values", () => {
    expect(normalizePresentationInput({ iconKind: "emoji", iconValue: "ab" })).toEqual({
      ok: false,
      message: "Enter a single emoji character.",
    })
    expect(normalizePresentationInput({ iconKind: "emoji", iconValue: "🚀🚀" })).toEqual({
      ok: false,
      message: "Enter a single emoji character.",
    })
    expect(normalizePresentationInput({ iconKind: "emoji", iconValue: "🚀".repeat(9) })).toEqual({
      ok: false,
      message: "Enter a single emoji character.",
    })
  })
})

describe("presentation helpers", () => {
  it("maps cover presets to their CSS classes", () => {
    expect(coverClassFor("mint-triangles")).toBe("nocs-cover-mint-triangles")
    expect(coverClassFor("charcoal-grain")).toBe("nocs-cover-charcoal-grain")
    expect(coverClassFor("nope")).toBeNull()
    expect(coverClassFor("")).toBeNull()
    expect(coverClassFor(null)).toBeNull()
    expect(coverClassFor(undefined)).toBeNull()
  })

  it("detects persisted presentation values", () => {
    expect(hasPresentation(null)).toBe(false)
    expect(hasPresentation(undefined)).toBe(false)
    expect(
      hasPresentation({ coverPreset: null, iconKind: null, iconValue: null, iconColor: null })
    ).toBe(false)
    expect(
      hasPresentation({ coverPreset: "sky-mist", iconKind: null, iconValue: null, iconColor: null })
    ).toBe(true)
    expect(
      hasPresentation({
        coverPreset: null,
        iconKind: "emoji",
        iconValue: "🚀",
        iconColor: null,
      })
    ).toBe(true)
  })
})
