export type DraftRecord = {
  markdown: string
  baseRevision: string
  savedAt: number
}

function draftKey(documentId: string): string {
  return `nocs:draft:${documentId}`
}

export function clearStoredDraft(documentId: string): void {
  try {
    const key = draftKey(documentId)
    window.localStorage.removeItem(key)
    const legacyPrefix = `${key}:`
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const candidate = window.localStorage.key(index)
      if (candidate?.startsWith(legacyPrefix)) window.localStorage.removeItem(candidate)
    }
  } catch {
    // Storage can be unavailable.
  }
}

export function readDraft(documentId: string, currentRevision: string): DraftRecord | null {
  try {
    const raw = window.localStorage.getItem(draftKey(documentId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DraftRecord>
      if (typeof parsed.markdown === "string") {
        return {
          markdown: parsed.markdown,
          baseRevision:
            typeof parsed.baseRevision === "string" ? parsed.baseRevision : currentRevision,
          savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
        }
      }
    }

    const prefix = `${draftKey(documentId)}:`
    const legacyKeys: string[] = []
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const candidate = window.localStorage.key(index)
      if (candidate?.startsWith(prefix)) legacyKeys.push(candidate)
    }
    const preferred =
      legacyKeys.find((candidate) => candidate === `${prefix}${currentRevision}`) ??
      legacyKeys[0]
    if (!preferred) return null
    const markdown = window.localStorage.getItem(preferred)
    const baseRevision = preferred.slice(prefix.length) || currentRevision
    if (typeof markdown !== "string") return null
    for (const legacy of legacyKeys) window.localStorage.removeItem(legacy)
    return { markdown, baseRevision, savedAt: 0 }
  } catch {
    return null
  }
}

export function hasStoredDraft(
  documentId: string,
  currentRevision: string,
  currentContent: string
): boolean {
  const draft = readDraft(documentId, currentRevision)
  return Boolean(draft && draft.markdown !== currentContent)
}

export function writeDraft(documentId: string, draft: DraftRecord): void {
  try {
    window.localStorage.setItem(draftKey(documentId), JSON.stringify(draft))
  } catch {
    // Ignore quota and private-mode failures.
  }
}

export function splitLeadingHeading(markdown: string): {
  hasHeading: boolean
  headingText: string
  body: string
} {
  const match = /^#\s+([^\r\n]+)(?:\r?\n+|$)/.exec(markdown)
  if (!match) return { hasHeading: false, headingText: "", body: markdown }
  return {
    hasHeading: true,
    headingText: match[1]?.trim() ?? "",
    body: markdown.slice(match[0].length),
  }
}

export function combineHeadingAndBody(headingText: string, body: string): string {
  const clean = headingText.replace(/\r?\n/g, " ").trim()
  if (!clean) return body
  return body ? `# ${clean}\n\n${body}` : `# ${clean}\n`
}
