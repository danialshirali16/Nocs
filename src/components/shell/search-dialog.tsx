"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { SearchIcon } from "lucide-react"

import {
  SearchResultRowContent,
  type SearchResultItem,
} from "@/components/shell/search-result-row"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"
import { cn } from "cn"

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; results: SearchResultItem[]; count?: number }
  | { status: "error"; message: string }

export function SearchDialog({
  open,
  onOpenChange,
  workspaceSlug,
  workspaceName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceSlug: string
  workspaceName: string
}) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const returnFocusRef = React.useRef<HTMLElement | null>(null)
  const [query, setQuery] = React.useState("")
  const [state, setState] = React.useState<SearchState>({ status: "idle" })
  const [active, setActive] = React.useState(0)
  const [retry, setRetry] = React.useState(0)

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!next) {
        setQuery("")
        setState({ status: "idle" })
        setActive(0)
        const previous = returnFocusRef.current
        returnFocusRef.current = null
        if (previous && document.contains(previous)) {
          requestAnimationFrame(() => previous.focus())
        }
      } else {
        setActive(0)
      }
      onOpenChange(next)
    },
    [onOpenChange]
  )

  React.useEffect(() => {
    if (!open) return
    if (document.activeElement instanceof HTMLElement) {
      returnFocusRef.current = document.activeElement
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [open])

  React.useEffect(() => {
    if (!open) return
    const text = query.trim()
    if (!text) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setState({ status: "loading" })
      try {
        const response = await fetch(
          `/api/search?workspace=${encodeURIComponent(workspaceSlug)}&q=${encodeURIComponent(
            text
          )}&limit=20`,
          { signal: controller.signal }
        )
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as
            | { error?: { message?: string } }
            | null
          throw new Error(payload?.error?.message ?? "Search is unavailable")
        }
        const payload = (await response.json()) as {
          results: SearchResultItem[]
          count?: number
        }
        setState({ status: "ready", results: payload.results ?? [], count: payload.count })
        setActive(0)
      } catch (error) {
        if (controller.signal.aborted) return
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "Search is unavailable",
        })
      }
    }, 140)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, query, workspaceSlug, retry])

  function onQueryChange(next: string) {
    setQuery(next)
    if (!next.trim()) {
      setState({ status: "idle" })
      setActive(0)
    } else {
      setState({ status: "loading" })
    }
  }

  React.useEffect(() => {
    if (!open || state.status !== "ready") return
    document.getElementById(`search-result-${active}`)?.scrollIntoView({ block: "nearest" })
  }, [active, open, state.status])

  function openResult(result: SearchResultItem) {
    returnFocusRef.current = null
    handleOpenChange(false)
    router.push(`/w/${workspaceSlug}/d/${result.documentId}`)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (state.status !== "ready") return
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((index) => (state.results.length === 0 ? 0 : (index + 1) % state.results.length))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((index) =>
        state.results.length === 0 ? 0 : (index - 1 + state.results.length) % state.results.length
      )
    } else if (event.key === "Enter" && state.results.length > 0) {
      event.preventDefault()
      const result = state.results[Math.min(active, state.results.length - 1)]
      if (result) openResult(result)
    }
  }

  const trimmed = query.trim()
  const results = state.status === "ready" ? state.results : []
  const activeId = results.length > 0 ? `search-result-${active}` : undefined
  const fullSearchHref = `/search?workspace=${encodeURIComponent(workspaceSlug)}&q=${encodeURIComponent(trimmed)}`

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="top-[10%] translate-y-0 gap-0 overflow-hidden rounded-[12px] border border-border bg-popover p-0 shadow-[0_12px_36px_rgba(15,15,15,0.14)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.5)] sm:max-w-[600px]"
        showCloseButton={false}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search documents</DialogTitle>
          <DialogDescription>
            Search titles and content in {workspaceName}. Results respect your access.
          </DialogDescription>
        </DialogHeader>

        <div className="flex h-12 items-center gap-2.5 border-b border-border px-3.5">
          <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={`Search ${workspaceName}…`}
            aria-label="Search documents"
            aria-controls="search-results"
            aria-activedescendant={activeId}
            role="combobox"
            aria-expanded
            aria-autocomplete="list"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
          />
          <Kbd className="h-5 border border-border bg-background px-1.5 text-[10px]">esc</Kbd>
        </div>

        <div
          id="search-results"
          role="listbox"
          aria-label="Search results"
          className="nocs-scroll max-h-[min(58vh,480px)] min-h-[84px] overscroll-contain overflow-y-auto p-1.5"
        >
          {state.status === "idle" ? (
            <div className="px-3 py-8 text-center text-[13px] leading-6 text-muted-foreground">
              <p>
                Search titles and document content in{" "}
                <span className="font-medium text-foreground">{workspaceName}</span>.
              </p>
              <p className="text-xs">Results always follow your current access.</p>
            </div>
          ) : null}

          {state.status === "loading" ? (
            <div className="space-y-1" aria-label="Searching">
              {[0, 1, 2].map((item) => (
                <div key={item} className="animate-pulse rounded-md px-3 py-2.5">
                  <div className="h-3.5 w-1/3 rounded bg-muted" />
                  <div className="mt-2 h-3 w-2/3 rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : null}

          {state.status === "error" ? (
            <div role="alert" className="px-3 py-8 text-center text-[13px]">
              <p className="font-medium text-foreground">Search is unavailable</p>
              <p className="mt-1 text-muted-foreground">{state.message}</p>
              <button
                type="button"
                className="mt-3 text-xs font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => setRetry((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          ) : null}

          {state.status === "ready" && results.length === 0 ? (
            <div className="px-3 py-8 text-center text-[13px]">
              <p className="font-medium text-foreground">No documents found</p>
              <p className="mt-1 text-muted-foreground">
                Try another word, or check that you can open the folder you expect.
              </p>
            </div>
          ) : null}

          {results.map((result, index) => {
            const selected = index === active
            return (
              <button
                key={result.documentId}
                id={`search-result-${index}`}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => openResult(result)}
                onPointerMove={() => setActive(index)}
                className={cn(
                  "group flex w-full items-start gap-2.5 rounded-[6px] px-2.5 py-2 text-left outline-none transition-colors",
                  selected ? "bg-accent text-foreground" : "hover:bg-accent/60"
                )}
              >
                <SearchResultRowContent result={result} query={query} selected={selected} />
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border px-3.5 py-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-2.5">
            <span>
              {state.status === "ready"
                ? `${state.count ?? results.length} authorized result${
                    (state.count ?? results.length) === 1 ? "" : "s"
                  }`
                : `Scoped to ${workspaceName}`}
            </span>
            {trimmed ? (
              <Link
                href={fullSearchHref}
                onClick={() => {
                  returnFocusRef.current = null
                  handleOpenChange(false)
                }}
                className="font-medium text-primary hover:underline"
              >
                Open full results
              </Link>
            ) : null}
          </span>
          <span className="hidden items-center gap-3 sm:flex">
            <span className="flex items-center gap-1">
              <Kbd className="h-4 min-w-4 border border-border bg-background text-[10px]">↑↓</Kbd>
              Move
            </span>
            <span className="flex items-center gap-1">
              <Kbd className="h-4 min-w-4 border border-border bg-background text-[10px]">↵</Kbd>
              Open
            </span>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  )
}
