import { createHash } from "node:crypto"

import { getDb } from "@/server/db/client"
import { effectiveView, type AclContext } from "@/server/acl/resolve"
import { ensureSearchIndexReady } from "@/server/documents/reconcile"
import { AppError, InvalidInputError } from "@/server/errors"
import { normalizeSearchText } from "@/server/search/index"

export type SearchResult = {
  documentId: string
  title: string
  snippet: string
}

type CursorPayload = {
  v: 2
  s: string
  o: number
  q: string
  w: string
  u: string
}

type RawCursorPayload = {
  v?: unknown
  s?: unknown
  o?: unknown
  q?: unknown
  w?: unknown
  u?: unknown
}

const COUNT_CAP = 1000
const BM25_K1 = 1.2
const BM25_B = 0.75
const TITLE_WEIGHT = 4.0
const BODY_WEIGHT = 1.0
const WORD_RE = /[\p{L}\p{N}]+/gu

function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

function decodeCursor(cursor: string): CursorPayload {
  let parsed: RawCursorPayload
  try {
    parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as RawCursorPayload
  } catch {
    throw new InvalidInputError("Invalid cursor")
  }
  if (parsed.v === 1) {
    throw new AppError("cursor_expired", "The search index changed; start a new search", 400)
  }
  if (
    parsed.v !== 2 ||
    typeof parsed.s !== "string" ||
    typeof parsed.o !== "number" ||
    !Number.isInteger(parsed.o) ||
    parsed.o < 0 ||
    typeof parsed.q !== "string" ||
    typeof parsed.w !== "string" ||
    typeof parsed.u !== "string"
  ) {
    throw new InvalidInputError("Invalid cursor")
  }
  return {
    v: 2,
    s: parsed.s,
    o: parsed.o,
    q: parsed.q,
    w: parsed.w,
    u: parsed.u,
  }
}

function queryHash(ftsQuery: string, workspaceId: string): string {
  return createHash("sha256").update(`${workspaceId}\u0000${ftsQuery}`).digest("hex").slice(0, 16)
}

function extractTerms(raw: string): string[] {
  const normalized = normalizeSearchText(raw)
  return normalized
    .split(" ")
    .map((term) => term.replace(/["*()^:]/g, "").trim())
    .filter((term) => term.length > 0)
}

export function buildFtsQuery(raw: string): string {
  const terms = extractTerms(raw)
  if (terms.length === 0) return ""
  return terms.map((term) => `"${term.replaceAll('"', '""')}"`).join(" AND ")
}

type AuthorizedFtsRow = {
  rowid: number
  item_id: string
  title: string
  content: string
  snippet: string | null
}

type RankedRow = {
  itemId: string
  title: string
  content: string
  snippet: string
  score: number
}

function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(WORD_RE)
  return matches ?? []
}

function countTermHits(tokens: string[], term: string): number {
  let hits = 0
  for (const token of tokens) {
    if (token === term) hits += 1
  }
  return hits
}

function bm25Tf(tf: number, docLen: number, avgLen: number): number {
  if (tf <= 0) return 0
  const safeAvg = avgLen > 0 ? avgLen : 1
  return (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * (docLen / safeAvg)))
}

function rankAuthorizedRows(rows: AuthorizedFtsRow[], rawTerms: string[]): RankedRow[] {
  if (rows.length === 0) return []

  const lowerTerms = Array.from(new Set(rawTerms.map((term) => term.toLowerCase())))
  const phrase = lowerTerms.join(" ")

  const prepared = rows.map((row) => {
    const titleTokens = tokenize(row.title)
    const bodyTokens = tokenize(row.content)
    return {
      row,
      titleLower: row.title.toLowerCase(),
      contentLower: row.content.toLowerCase(),
      titleTokens,
      bodyTokens,
    }
  })

  const avgTitleLen =
    prepared.reduce((sum, item) => sum + item.titleTokens.length, 0) / prepared.length
  const avgBodyLen =
    prepared.reduce((sum, item) => sum + item.bodyTokens.length, 0) / prepared.length

  const ranked: RankedRow[] = prepared.map((item) => {
    let score = 0
    for (const term of lowerTerms) {
      const titleTf = countTermHits(item.titleTokens, term)
      const bodyTf = countTermHits(item.bodyTokens, term)
      score +=
        TITLE_WEIGHT * bm25Tf(titleTf, item.titleTokens.length, avgTitleLen) +
        BODY_WEIGHT * bm25Tf(bodyTf, item.bodyTokens.length, avgBodyLen)
    }
    if (phrase.length > 0) {
      if (item.titleLower.includes(phrase)) score += 2.0
      if (item.contentLower.includes(phrase)) score += 0.5
    }
    return {
      itemId: item.row.item_id,
      title: item.row.title,
      content: item.row.content,
      snippet: item.row.snippet?.trim() || item.row.title,
      score: Math.round(score * 1_000_000) / 1_000_000,
    }
  })

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    const titleCmp = a.title.localeCompare(b.title, "en", { sensitivity: "base" })
    if (titleCmp !== 0) return titleCmp
    return a.itemId.localeCompare(b.itemId)
  })

  return ranked
}

function computeSnapshotHash(ranked: RankedRow[]): string {
  const hash = createHash("sha256")
  for (const row of ranked) {
    hash.update(row.itemId)
    hash.update("\u0000")
    hash.update(row.title)
    hash.update("\u0000")
    hash.update(row.content)
    hash.update("\u0001")
  }
  return hash.digest("hex").slice(0, 16)
}

function fetchAuthorizedMatches(
  ctx: AclContext,
  ftsQuery: string
): AuthorizedFtsRow[] {
  // Resolve effective view authorization before scoring, counting, or paginating.
  const authorizedIds = new Set<string>()
  for (const item of ctx.items.values()) {
    if (item.kind === "document" && effectiveView(ctx, item.id).allowed) {
      authorizedIds.add(item.id)
    }
  }
  if (authorizedIds.size === 0) return []

  ensureSearchIndexReady()

  const db = getDb()
  const stmt = db.prepare(
    `SELECT rowid, item_id, title, content, snippet(documents_fts, 3, '', '', '…', 16) AS snippet
     FROM documents_fts
     WHERE documents_fts MATCH ? AND workspace_id = ?`
  )

  // Filter strictly to live authorized document IDs; if duplicate stale FTS rows exist
  // for one item, retain only the most recently inserted rowid.
  const latestByItem = new Map<string, AuthorizedFtsRow>()
  for (const row of stmt.iterate(ftsQuery, ctx.workspaceId) as Iterable<AuthorizedFtsRow>) {
    if (!authorizedIds.has(row.item_id)) continue
    const existing = latestByItem.get(row.item_id)
    if (!existing || row.rowid > existing.rowid) {
      latestByItem.set(row.item_id, row)
    }
  }

  return [...latestByItem.values()]
}

export function searchWorkspace(
  ctx: AclContext,
  input: {
    query: string
    cursor?: string
    limit?: number
    includeCount?: boolean
  }
): {
  results: SearchResult[]
  nextCursor?: string
  count?: number
  countCapped?: boolean
} {
  const terms = extractTerms(input.query)
  const ftsQuery = buildFtsQuery(input.query)
  if (!ftsQuery) {
    return {
      results: [],
      ...(input.includeCount ? { count: 0, countCapped: false } : {}),
    }
  }

  const rawLimit =
    typeof input.limit === "number" && Number.isFinite(input.limit) ? Math.floor(input.limit) : 20
  const limit = Math.min(Math.max(rawLimit, 1), 100)
  const qhash = queryHash(ftsQuery, ctx.workspaceId)

  // Validate cursor structure and scope before computing matches.
  let decodedCursor: CursorPayload | null = null
  if (input.cursor !== undefined) {
    decodedCursor = decodeCursor(input.cursor)
    if (
      decodedCursor.w !== ctx.workspaceId ||
      decodedCursor.u !== ctx.userId ||
      decodedCursor.q !== qhash
    ) {
      throw new InvalidInputError("Cursor does not match this search")
    }
  }

  const authorizedRows = fetchAuthorizedMatches(ctx, ftsQuery)
  const ranked = rankAuthorizedRows(authorizedRows, terms)
  const snapshot = computeSnapshotHash(ranked)

  let offset = 0
  if (decodedCursor) {
    if (decodedCursor.s !== snapshot) {
      throw new AppError("cursor_expired", "The search index changed; start a new search", 400)
    }
    offset = decodedCursor.o
  }

  const pageSlice = ranked.slice(offset, offset + limit)
  const nextOffset = offset + pageSlice.length
  const nextCursor =
    nextOffset < ranked.length
      ? encodeCursor({
          v: 2,
          s: snapshot,
          o: nextOffset,
          q: qhash,
          w: ctx.workspaceId,
          u: ctx.userId,
        })
      : undefined

  const results: SearchResult[] = pageSlice.map((row) => ({
    documentId: row.itemId,
    title: row.title,
    snippet: row.snippet,
  }))

  let count: number | undefined
  let countCapped: boolean | undefined
  if (input.includeCount) {
    countCapped = ranked.length > COUNT_CAP
    count = countCapped ? COUNT_CAP : ranked.length
  }

  return {
    results,
    nextCursor,
    ...(input.includeCount ? { count, countCapped } : {}),
  }
}
