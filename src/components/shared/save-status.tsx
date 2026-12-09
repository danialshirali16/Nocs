"use client"

import * as React from "react"
import { CheckCircle2Icon, CircleAlertIcon, Loader2Icon } from "lucide-react"

import { formatRelativeTime } from "@/lib/display"
import { cn } from "cn"

export type SaveState = "idle" | "saving" | "saved" | "error" | "conflict"

export function SaveStatus({
  state,
  dirty,
  savedAt,
  className,
}: {
  state: SaveState
  dirty: boolean
  savedAt: number | null
  className?: string
}) {
  const [, setTick] = React.useState(0)

  React.useEffect(() => {
    if (state !== "saved" || !savedAt) return
    const timer = window.setInterval(() => setTick((value) => value + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [state, savedAt])

  const full =
    state === "saving"
      ? "Saving…"
      : state === "conflict"
        ? "Version conflict"
        : state === "error"
          ? "Save failed"
          : dirty
            ? "Unsaved changes"
            : state === "saved" && savedAt
              ? `Changes saved · ${formatRelativeTime(new Date(savedAt).toISOString())}`
              : "Saved"

  const short =
    state === "saving"
      ? "Saving"
      : state === "conflict"
        ? "Conflict"
        : state === "error"
          ? "Failed"
          : dirty
            ? "Unsaved"
            : "Saved"

  const tone =
    state === "conflict" || state === "error"
      ? "text-destructive"
      : state === "saving" || dirty
        ? "text-warning"
        : state === "saved"
          ? "text-success"
          : "text-muted-foreground"

  return (
    <span
      data-slot="save-status"
      data-state={state}
      title={full}
      className={cn("inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-medium", tone, className)}
    >
      {state === "saving" ? <Loader2Icon aria-hidden="true" className="size-3.5 animate-spin" /> : null}
      {state === "conflict" || state === "error" ? (
        <CircleAlertIcon aria-hidden="true" className="size-3.5" />
      ) : null}
      {state !== "saving" && state !== "conflict" && state !== "error" ? (
        dirty ? (
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        ) : (
          <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
        )
      ) : null}
      <span className="hidden sm:inline">{full}</span>
      <span className="hidden min-[400px]:inline sm:hidden">{short}</span>
      <span className="sr-only" aria-live="polite">
        {state === "conflict"
          ? "Version conflict"
          : state === "error"
            ? "Save failed"
            : state === "saving"
              ? "Saving"
              : dirty
                ? "Unsaved changes"
                : "Saved"}
      </span>
    </span>
  )
}
