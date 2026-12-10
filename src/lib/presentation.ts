export const COVER_PRESET_IDS = [
  "mint-triangles",
  "sage-grid",
  "slate-waves",
  "amber-horizon",
  "sky-mist",
  "charcoal-grain",
] as const

export type CoverPresetId = (typeof COVER_PRESET_IDS)[number]

export const ICON_COLOR_IDS = [
  "emerald",
  "slate",
  "blue",
  "amber",
  "rose",
  "violet",
] as const

export type IconColorId = (typeof ICON_COLOR_IDS)[number]

export const CURATED_ICON_IDS = [
  "file-text",
  "book-open",
  "terminal",
  "shield",
  "rocket",
  "flame",
  "wrench",
  "database",
  "layers",
  "check-circle",
  "compass",
  "server",
  "git-branch",
  "sparkles",
  "alert-triangle",
  "folder",
] as const

export type CuratedIconId = (typeof CURATED_ICON_IDS)[number]

export type IconKind = "lucide" | "emoji"

export type ItemPresentation = {
  coverPreset: CoverPresetId | null
  iconKind: IconKind | null
  iconValue: string | null
  iconColor: IconColorId | null
}

export type ItemPresentationInput = {
  coverPreset?: string | null
  iconKind?: string | null
  iconValue?: string | null
  iconColor?: string | null
}

export const COVER_PRESETS: Array<{
  id: CoverPresetId
  label: string
  className: string
}> = [
  { id: "mint-triangles", label: "Mint geometry", className: "nocs-cover-mint-triangles" },
  { id: "sage-grid", label: "Sage dots", className: "nocs-cover-sage-grid" },
  { id: "slate-waves", label: "Slate lines", className: "nocs-cover-slate-waves" },
  { id: "amber-horizon", label: "Amber horizon", className: "nocs-cover-amber-horizon" },
  { id: "sky-mist", label: "Sky mist", className: "nocs-cover-sky-mist" },
  { id: "charcoal-grain", label: "Neutral grid", className: "nocs-cover-charcoal-grain" },
]

export const ICON_COLOR_STYLES: Record<
  IconColorId,
  {
    label: string
    badgeClass: string
    miniClass: string
    swatchClass: string
  }
> = {
  emerald: {
    label: "Emerald",
    badgeClass: "bg-[#117a46] text-white dark:bg-[#238a56] dark:text-white",
    miniClass: "bg-[#e7f6ee] text-[#0e663a] dark:bg-[#132b1f] dark:text-[#6ee0a4]",
    swatchClass: "bg-[#117a46] dark:bg-[#34b876]",
  },
  slate: {
    label: "Slate",
    badgeClass: "bg-[#334155] text-white dark:bg-[#475569] dark:text-white",
    miniClass: "bg-[#eef2f6] text-[#334155] dark:bg-[#1e2631] dark:text-[#cbd5e1]",
    swatchClass: "bg-[#475569] dark:bg-[#94a3b8]",
  },
  blue: {
    label: "Blue",
    badgeClass: "bg-[#176ec4] text-white dark:bg-[#2563eb] dark:text-white",
    miniClass: "bg-[#e7f2fc] text-[#1565b8] dark:bg-[#17283d] dark:text-[#7ec0ff]",
    swatchClass: "bg-[#176ec4] dark:bg-[#5ca8f6]",
  },
  amber: {
    label: "Amber",
    badgeClass: "bg-[#b45309] text-white dark:bg-[#d97706] dark:text-white",
    miniClass: "bg-[#fef3c7] text-[#92400e] dark:bg-[#332411] dark:text-[#fbbf24]",
    swatchClass: "bg-[#d97706] dark:bg-[#fbbf24]",
  },
  rose: {
    label: "Rose",
    badgeClass: "bg-[#be123c] text-white dark:bg-[#e11d48] dark:text-white",
    miniClass: "bg-[#ffe4e6] text-[#be123c] dark:bg-[#361720] dark:text-[#fda4af]",
    swatchClass: "bg-[#e11d48] dark:bg-[#fb7185]",
  },
  violet: {
    label: "Violet",
    badgeClass: "bg-[#6d28d9] text-white dark:bg-[#7c3aed] dark:text-white",
    miniClass: "bg-[#f3e8ff] text-[#6d28d9] dark:bg-[#281b3d] dark:text-[#c4b5fd]",
    swatchClass: "bg-[#7c3aed] dark:bg-[#a78bfa]",
  },
}

const COVER_SET = new Set<string>(COVER_PRESET_IDS)
const COLOR_SET = new Set<string>(ICON_COLOR_IDS)
const ICON_SET = new Set<string>(CURATED_ICON_IDS)

export function isCoverPresetId(value: string | null | undefined): value is CoverPresetId {
  return Boolean(value && COVER_SET.has(value))
}

export function isIconColorId(value: string | null | undefined): value is IconColorId {
  return Boolean(value && COLOR_SET.has(value))
}

export function isCuratedIconId(value: string | null | undefined): value is CuratedIconId {
  return Boolean(value && ICON_SET.has(value))
}

export function coverClassFor(preset: string | null | undefined): string | null {
  if (!isCoverPresetId(preset)) return null
  return COVER_PRESETS.find((item) => item.id === preset)?.className ?? null
}

function isValidSingleEmoji(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 16) return false
  if (/[\u0000-\u001f\u007f<>'"`\\]/.test(trimmed)) return false
  const segmenter =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new Intl.Segmenter("en", { granularity: "grapheme" })
      : null
  if (segmenter) {
    const graphemes = Array.from(segmenter.segment(trimmed))
    if (graphemes.length !== 1) return false
  } else if (Array.from(trimmed).length > 4) {
    return false
  }
  return /\p{Extended_Pictographic}/u.test(trimmed)
}

export function normalizePresentationInput(
  input: ItemPresentationInput
): { ok: true; value: ItemPresentation | null } | { ok: false; message: string } {
  const rawCover = input.coverPreset?.trim() || null
  if (rawCover && !isCoverPresetId(rawCover)) {
    return { ok: false, message: "Choose one of the built-in cover styles." }
  }
  const coverPreset: CoverPresetId | null = rawCover ? (rawCover as CoverPresetId) : null

  const rawKind = input.iconKind?.trim() || null
  const rawValue = input.iconValue?.trim() || null
  const rawColor = input.iconColor?.trim() || null

  let iconKind: IconKind | null = null
  let iconValue: string | null = null
  let iconColor: IconColorId | null = null

  if (rawKind || rawValue) {
    if (rawKind === "lucide") {
      if (!isCuratedIconId(rawValue)) {
        return { ok: false, message: "Choose one of the supported page icons." }
      }
      if (rawColor && !isIconColorId(rawColor)) {
        return { ok: false, message: "Choose a supported icon color." }
      }
      iconKind = "lucide"
      iconValue = rawValue
      iconColor = rawColor ? (rawColor as IconColorId) : "emerald"
    } else if (rawKind === "emoji") {
      if (!rawValue || !isValidSingleEmoji(rawValue)) {
        return { ok: false, message: "Enter a single emoji character." }
      }
      iconKind = "emoji"
      iconValue = rawValue
      iconColor = null
    } else {
      return { ok: false, message: "Unsupported icon type." }
    }
  }

  if (!coverPreset && !iconKind) {
    return { ok: true, value: null }
  }
  return {
    ok: true,
    value: { coverPreset, iconKind, iconValue, iconColor },
  }
}

export function hasPresentation(presentation: ItemPresentation | null | undefined): boolean {
  return Boolean(presentation && (presentation.coverPreset || presentation.iconValue))
}
