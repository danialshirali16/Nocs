"use client"

import * as React from "react"

import { SegmentedControl } from "@/components/shared/segmented-control"

export function RevisionDetailTabs({
  changesContent,
  previewContent,
  additions,
  deletions,
  comparisonSummary,
  defaultTab = "changes",
}: {
  changesContent: React.ReactNode
  previewContent: React.ReactNode
  additions: number | null
  deletions: number | null
  comparisonSummary: string | null
  defaultTab?: "changes" | "preview"
}) {
  const [tab, setTab] = React.useState<"changes" | "preview">(defaultTab)

  return (
    <div className="mt-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <SegmentedControl
          label="Revision details"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "changes", label: "Changes" },
            { value: "preview", label: "Preview" },
          ]}
          className="h-7 [&_[data-slot=segmented-control-item]]:h-[1.375rem] [&_[data-slot=segmented-control-item]]:px-2"
        />
        {tab === "changes" && additions !== null && deletions !== null ? (
          <span className="flex items-center gap-2 font-mono text-xs">
            <span className="text-diff-add-foreground">+{additions}</span>
            <span className="text-diff-remove-foreground">−{deletions}</span>
          </span>
        ) : null}
      </div>

      {tab === "changes" ? (
        <div>
          {comparisonSummary ? (
            <p className="mb-2 text-xs text-muted-foreground">{comparisonSummary}</p>
          ) : null}
          {changesContent}
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-background p-3.5 text-sm">
          {previewContent}
        </div>
      )}
    </div>
  )
}
