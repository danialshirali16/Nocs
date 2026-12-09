import * as React from "react"
import { ArrowRightIcon, FileTextIcon } from "lucide-react"

import {
  formatRelativeTime,
  resolveDocumentTitle,
  stripMarkdownToPlainText,
} from "@/lib/display"

export type SearchResultItem = {
  documentId: string
  title: string
  filename?: string
  snippet: string
  path?: string
  updatedAt?: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function HighlightMatch({ text, query }: { text: string; query: string }) {
  const terms = Array.from(
    new Set(
      query
        .trim()
        .split(/\s+/)
        .map((term) => term.trim())
        .filter(Boolean)
    )
  ).sort((a, b) => b.length - a.length)
  if (terms.length === 0) return <>{text}</>
  const pattern = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi")
  return (
    <>
      {text.split(pattern).map((part, index) =>
        terms.some((term) => part.toLowerCase() === term.toLowerCase()) ? (
          <mark key={index} className="search-hit font-medium">
            {part}
          </mark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        )
      )}
    </>
  )
}

export function SearchResultRowContent({
  result,
  query,
  selected = false,
  showUpdated = false,
}: {
  result: SearchResultItem
  query: string
  selected?: boolean
  showUpdated?: boolean
}) {
  const title = resolveDocumentTitle(result.title, result.filename ?? result.title)
  const plainSnippet = stripMarkdownToPlainText(result.snippet).replace(/\.{3}/g, "…")

  return (
    <>
      <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-muted-foreground/80">
        <FileTextIcon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span
            dir="auto"
            className="truncate text-[13.5px] font-medium text-foreground"
          >
            <HighlightMatch text={title} query={query} />
          </span>
          {result.path ? (
            <span className="ml-auto hidden shrink-0 text-[12px] text-muted-foreground sm:block">
              {result.path}
            </span>
          ) : null}
        </span>
        {plainSnippet ? (
          <span
            dir="auto"
            className="mt-0.5 line-clamp-2 block text-[12.5px] leading-5 text-muted-foreground"
          >
            <HighlightMatch text={plainSnippet} query={query} />
          </span>
        ) : null}
        {showUpdated && result.updatedAt ? (
          <span className="mt-1 block text-[11px] text-muted-foreground">
            Updated {formatRelativeTime(result.updatedAt)}
          </span>
        ) : null}
      </span>
      {selected ? (
        <ArrowRightIcon
          aria-hidden="true"
          className="mt-1 size-3.5 shrink-0 text-muted-foreground"
        />
      ) : null}
    </>
  )
}
