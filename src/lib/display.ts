export function displayDocumentTitle(name: string): string {
  const base = name.replace(/\.md$/i, "").trim()
  if (!base) return name
  if (!/[-_]/.test(base)) return base
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\p{Ll}/gu, (letter) => letter.toUpperCase())
    .trim()
}

export function versionOrdinal(indexFromNewest: number, total: number): string {
  return `Version ${Math.max(1, total - indexFromNewest)}`
}

export function textLanguage(text: string): "fa" | "en" {
  return /[֐-ࣿ]/.test(text) ? "fa" : "en"
}

export function resolveDocumentTitle(
  title: string | null | undefined,
  filename: string
): string {
  const trimmed = title?.trim()
  if (trimmed) return trimmed
  return displayDocumentTitle(filename)
}

export function stripMarkdownToPlainText(input: string): string {
  return input
    .replace(/```[^\n]*\n?/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(^|\s)#{1,6}\s+/g, "$1")
    .replace(/(^|\s)>\s+/g, "$1")
    .replace(/(^|\s)[-*+]\s+\[[ xX]\]\s+/g, "$1")
    .replace(/(^|\s)[-*+]\s+/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/\|?[\s:-]+\|[\s|:-]+/g, " ")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/^·\s*|\s*·$/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function folderPathOf(path: string): string {
  const index = path.lastIndexOf("/")
  return index === -1 ? "" : path.slice(0, index)
}

export type DocumentHeading = {
  id: string
  text: string
  level: number
}

export function slugifyHeading(text: string): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
  return slug || "section"
}

export function extractHeadings(markdown: string): DocumentHeading[] {
  const headings: DocumentHeading[] = []
  const counts = new Map<string, number>()
  let inFence = false
  for (const rawLine of markdown.split("\n")) {
    const line = rawLine.trim()
    if (/^```|^~~~/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{2,3})\s+(.+?)\s*#*$/.exec(line)
    if (!match) continue
    const level = match[1].length
    const text = stripMarkdownToPlainText(match[2])
    if (!text) continue
    const base = slugifyHeading(text)
    const seen = counts.get(base) ?? 0
    counts.set(base, seen + 1)
    headings.push({
      id: seen === 0 ? base : `${base}-${seen + 1}`,
      text,
      level,
    })
  }
  return headings
}

export function formatRelativeTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  const diff = Date.now() - date.getTime()
  const minutes = Math.round(diff / 60_000)
  if (Math.abs(diff) < 60_000) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(date)
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
}
