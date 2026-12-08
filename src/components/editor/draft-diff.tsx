"use client"

import * as React from "react"

import { collapseUnchanged, diffLines } from "@/lib/text-diff"
import { cn } from "cn"

export function DraftDiff({
  latest,
  draft,
  className,
}: {
  latest: string
  draft: string
  className?: string
}) {
  const diff = React.useMemo(() => diffLines(latest, draft), [latest, draft])
  const segments = React.useMemo(() => collapseUnchanged(diff), [diff])

  return (
    <div className={cn("overflow-hidden rounded-[6px] border border-border bg-background", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-2">
        <p className="text-xs font-medium text-foreground">Latest saved → your draft</p>
        <span className="flex items-center gap-2 font-mono text-xs" aria-label={`${diff.additions} added lines, ${diff.deletions} removed lines`}>
          <span className="text-diff-add-foreground">+{diff.additions}</span>
          <span className="text-diff-remove-foreground">−{diff.deletions}</span>
        </span>
      </div>
      <div className="folio-scroll max-h-[46vh] overflow-auto" dir="ltr">
        <div className="min-w-[520px] font-mono text-[11.5px]">
          {segments.map((segment, index) =>
            segment.kind === "gap" ? (
              <div
                key={`gap-${index}`}
                className="border-y border-border bg-muted/35 px-3 py-1 text-center font-sans text-[11px] text-muted-foreground"
              >
                {segment.count} unchanged line{segment.count === 1 ? "" : "s"}
              </div>
            ) : (
              <div
                key={`line-${segment.index}`}
                className={cn(
                  "grid grid-cols-[40px_40px_18px_1fr] items-start leading-5",
                  segment.line.kind === "add" && "bg-diff-add text-diff-add-foreground",
                  segment.line.kind === "remove" && "bg-diff-remove text-diff-remove-foreground"
                )}
                aria-label={
                  segment.line.kind === "add"
                    ? "Added line"
                    : segment.line.kind === "remove"
                      ? "Removed line"
                      : "Unchanged line"
                }
              >
                <span className="px-2 py-0.5 text-right text-[10.5px] text-muted-foreground/70 tabular-nums select-none">
                  {segment.line.oldNumber ?? ""}
                </span>
                <span className="px-2 py-0.5 text-right text-[10.5px] text-muted-foreground/70 tabular-nums select-none">
                  {segment.line.newNumber ?? ""}
                </span>
                <span className="py-0.5 text-center font-semibold select-none">
                  {segment.line.kind === "add"
                    ? "+"
                    : segment.line.kind === "remove"
                      ? "−"
                      : " "}
                </span>
                <span className="whitespace-pre py-0.5 pr-4">
                  {segment.line.text || " "}
                </span>
              </div>
            )
          )}
        </div>
      </div>
      {diff.approximate ? (
        <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          This document is large, so the comparison shows the changed blocks rather than a
          line-by-line alignment.
        </p>
      ) : null}
    </div>
  )
}
