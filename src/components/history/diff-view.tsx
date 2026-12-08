import { cn } from "cn"

type DiffLine = {
  kind: "add" | "remove" | "context" | "hunk"
  oldNumber?: number
  newNumber?: number
  text: string
}

type ParsedDiff = {
  lines: DiffLine[]
  headers: string[]
  additions: number
  deletions: number
}

function formatHunkHeader(raw: string): string {
  const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(raw)
  if (!match) return "Changed section"
  const newStart = Number(match[3])
  const newCount = match[4] !== undefined ? Number(match[4]) : 1
  if (newCount <= 1) return `Around line ${newStart}`
  return `Lines ${newStart}–${newStart + newCount - 1}`
}

function parseUnifiedDiff(diff: string): ParsedDiff {
  const lines = diff.split("\n")
  const parsed: DiffLine[] = []
  const headers: string[] = []
  let oldNumber = 0
  let newNumber = 0
  let additions = 0
  let deletions = 0

  for (const line of lines) {
    if (
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file mode") ||
      line.startsWith("deleted file mode") ||
      line.startsWith("similarity index") ||
      line.startsWith("rename from") ||
      line.startsWith("rename to")
    ) {
      if (line) headers.push(line)
      continue
    }
    if (line.startsWith("@@")) {
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@\s*(.*)$/.exec(line)
      if (match) {
        oldNumber = Number(match[1])
        newNumber = Number(match[2])
        parsed.push({ kind: "hunk", text: formatHunkHeader(line) })
      } else {
        parsed.push({ kind: "hunk", text: "Changed section" })
      }
      continue
    }
    if (!line && parsed.length === 0) continue
    if (line.startsWith("+")) {
      additions += 1
      parsed.push({ kind: "add", newNumber, text: line.slice(1) })
      newNumber += 1
    } else if (line.startsWith("-")) {
      deletions += 1
      parsed.push({ kind: "remove", oldNumber, text: line.slice(1) })
      oldNumber += 1
    } else if (line.startsWith(" ")) {
      parsed.push({ kind: "context", oldNumber, newNumber, text: line.slice(1) })
      oldNumber += 1
      newNumber += 1
    } else if (line.startsWith("\\ No newline")) {
      parsed.push({ kind: "context", text: line })
    }
  }

  return { lines: parsed, headers, additions, deletions }
}

export function diffStats(diff: string): { additions: number; deletions: number } {
  const parsed = parseUnifiedDiff(diff)
  return { additions: parsed.additions, deletions: parsed.deletions }
}

export function DiffView({
  diff,
  compact = false,
  className,
}: {
  diff: string
  compact?: boolean
  className?: string
}) {
  const parsed = parseUnifiedDiff(diff)
  if (!diff.trim() || parsed.lines.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-muted/40 px-3 py-5 text-xs text-muted-foreground">
        No changes between these versions.
      </p>
    )
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="overflow-hidden rounded-[6px] border border-border/80 bg-background">
        <div className="folio-scroll overflow-x-auto" tabIndex={0} aria-label="Scrollable diff">
          <div
            role="table"
            aria-label={compact ? "Changes in this version" : "Unified diff"}
            className={cn("font-mono", compact ? "min-w-0 text-[11.5px]" : "min-w-[560px] text-xs")}
          >
            <div role="rowgroup">
              {parsed.lines.map((line, index) => {
                if (line.kind === "hunk") {
                  return (
                    <div
                      key={index}
                      role="row"
                      className="border-y border-border bg-muted font-sans text-[11px] font-medium text-muted-foreground first:border-t-0"
                    >
                      <div role="cell" className="px-3 py-1.5">
                        {line.text}
                      </div>
                    </div>
                  )
                }
                const changeLabel =
                  line.kind === "add"
                    ? "Added line"
                    : line.kind === "remove"
                      ? "Removed line"
                      : "Unchanged line"
                return (
                  <div
                    key={index}
                    role="row"
                    className={cn(
                      "grid items-start leading-5",
                      compact ? "grid-cols-[20px_1fr]" : "grid-cols-[42px_42px_20px_1fr]",
                      line.kind === "add" && "bg-diff-add text-diff-add-foreground",
                      line.kind === "remove" && "bg-diff-remove text-diff-remove-foreground",
                      line.kind === "context" && "text-foreground"
                    )}
                  >
                    {compact ? null : (
                      <>
                        <span
                          role="cell"
                          aria-hidden="true"
                          className="px-2 py-0.5 text-right text-[11px] text-muted-foreground tabular-nums select-none"
                        >
                          {line.oldNumber ?? ""}
                        </span>
                        <span
                          role="cell"
                          aria-hidden="true"
                          className="px-2 py-0.5 text-right text-[11px] text-muted-foreground tabular-nums select-none"
                        >
                          {line.newNumber ?? ""}
                        </span>
                      </>
                    )}
                    <span role="cell" className="py-0.5 text-center font-semibold select-none">
                      <span className="sr-only">
                        {changeLabel}
                        {compact
                          ? ": "
                          : `, old line ${line.oldNumber ?? "none"}, new line ${
                              line.newNumber ?? "none"
                            }: `}
                      </span>
                      <span aria-hidden="true">
                        {line.kind === "add" ? "+" : line.kind === "remove" ? "−" : " "}
                      </span>
                    </span>
                    <span
                      role="cell"
                      className={cn("whitespace-pre py-0.5 pr-4", compact ? "pl-1.5" : "px-2")}
                    >
                      {line.text || " "}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {!compact && parsed.headers.length > 0 ? (
        <details className="group rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none font-medium text-foreground/85">
            Technical details
          </summary>
          <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-5">
            {parsed.headers.join("\n")}
          </pre>
        </details>
      ) : null}
    </div>
  )
}
