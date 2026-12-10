"use client"

import { AlertCircleIcon, CircleAlertIcon, GitCompareIcon } from "lucide-react"

import type { SaveState } from "@/components/shared/save-status"
import { Button } from "@/components/ui/button"

export function EditorStatusBanners({
  modeNotice,
  requireApproval,
  approvalSourceName,
  notice,
  status,
  staleDraft,
  conflictRevision,
  message,
  onViewLatest,
  onCompareDraft,
  onOpenOverwrite,
  onOpenReload,
  onOpenDiscard,
}: {
  modeNotice: string | null
  requireApproval: boolean
  approvalSourceName?: string | null
  notice: string | null
  status: SaveState
  staleDraft: boolean
  conflictRevision: string | null
  message: string | null
  onViewLatest: () => void
  onCompareDraft: () => void
  onOpenOverwrite: () => void
  onOpenReload: () => void
  onOpenDiscard: () => void
}) {
  return (
    <>
      {modeNotice ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-foreground"
        >
          <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <span>{modeNotice}</span>
        </div>
      ) : null}

      {requireApproval && !notice ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-primary/20 bg-accent-subtle/50 px-3 py-2 text-[12.5px] leading-5 text-foreground"
        >
          <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            Approval required
            {approvalSourceName ? ` (${approvalSourceName})` : ""}. Submitting sends a proposal
            for independent human review without changing the published version.
          </span>
        </div>
      ) : null}

      {notice ? (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-lg border border-border bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-muted-foreground"
        >
          <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {status === "conflict" ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-destructive/30 bg-diff-remove/70 px-4 py-3.5"
        >
          <p className="flex items-center gap-2 text-[13.5px] font-semibold text-destructive">
            <CircleAlertIcon className="size-4 shrink-0" />
            This document changed while you were editing. Your draft is still here.
          </p>
          <p className="mt-1 text-[12.5px] leading-5 text-foreground/80">
            Compare your draft with the latest saved version, then choose how to continue. Your
            draft will never overwrite newer content without your confirmation.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full bg-background px-3 text-[12.5px]"
              onClick={onViewLatest}
            >
              View latest
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full bg-background px-3 text-[12.5px]"
              onClick={onCompareDraft}
            >
              <GitCompareIcon className="size-3.5" /> Compare draft
            </Button>
            <Button
              size="sm"
              className="h-7 rounded-full bg-primary px-3 text-[12.5px] text-primary-foreground hover:bg-primary/90"
              onClick={onOpenOverwrite}
            >
              Save draft over latest
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2.5 text-[12.5px] hover:bg-background/60"
              onClick={onOpenReload}
            >
              Reload latest
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2.5 text-[12.5px] hover:bg-background/60"
              onClick={onOpenDiscard}
            >
              Discard draft
            </Button>
          </div>
          {conflictRevision ? (
            <p className="mt-2 text-[11.5px] text-muted-foreground">
              A newer version is available. Comparing or saving over latest uses that current
              revision.
            </p>
          ) : null}
        </div>
      ) : null}

      {staleDraft && status !== "conflict" ? (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-warning/30 bg-muted/70 px-3 py-2 text-[12.5px] leading-5 text-foreground"
        >
          <AlertCircleIcon className="size-3.5 shrink-0 text-warning" />
          <span className="min-w-0 flex-1">
            This draft is based on an older version of the document.
          </span>
          <Button variant="outline" size="xs" onClick={onCompareDraft}>
            Compare
          </Button>
          <Button variant="ghost" size="xs" onClick={onOpenReload}>
            Reload latest
          </Button>
        </div>
      ) : null}

      {message ? (
        <p role="alert" className="mt-4 flex items-start gap-2 text-xs text-destructive">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" /> {message}
        </p>
      ) : null}
    </>
  )
}
