"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ArrowLeftRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDateTime, versionOrdinal } from "@/lib/display"

type RevisionOption = {
  revision: string
  authorName: string
  source: string | null
  date: string
  current?: boolean
}

export function CompareControls({
  workspaceSlug,
  documentId,
  revisions,
  from,
  to,
}: {
  workspaceSlug: string
  documentId: string
  revisions: RevisionOption[]
  from: string | null
  to: string
}) {
  const router = useRouter()
  const push = (nextFrom: string | null, nextTo: string) => {
    const params = new URLSearchParams({ compare: "1", to: nextTo })
    if (nextFrom) params.set("from", nextFrom)
    router.push(`/w/${workspaceSlug}/d/${documentId}/history?${params.toString()}`)
  }

  const label = (option: RevisionOption, index: number) => {
    const source =
      option.source === "mcp" ? "via MCP" : option.source === "web" ? "Browser" : ""
    const parts = [
      versionOrdinal(index, revisions.length),
      option.current ? "Current" : null,
      option.authorName,
      source || null,
      formatDateTime(option.date),
    ].filter(Boolean)
    return parts.join(" · ")
  }

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <label
          className="mb-1.5 block text-xs font-medium text-muted-foreground"
          htmlFor="from-revision"
        >
          From
        </label>
        <Select
          value={from ?? "__empty__"}
          onValueChange={(value) =>
            push(!value || value === "__empty__" ? null : value, to)
          }
        >
          <SelectTrigger id="from-revision" aria-label="From revision" className="h-9 w-full">
            <SelectValue placeholder="Initial version (empty)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__empty__">Initial version (empty)</SelectItem>
            {revisions.map((option, index) => (
              <SelectItem key={option.revision} value={option.revision}>
                {label(option, index)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Swap versions"
              className="mb-0.5 hidden shrink-0 text-muted-foreground sm:inline-flex"
              disabled={!from}
              onClick={() => from && push(to, from)}
            >
              <ArrowLeftRightIcon />
            </Button>
          }
        />
        <TooltipContent>Swap From and To</TooltipContent>
      </Tooltip>
      <div className="min-w-0 flex-1">
        <label
          className="mb-1.5 block text-xs font-medium text-muted-foreground"
          htmlFor="to-revision"
        >
          To
        </label>
        <Select value={to} onValueChange={(value) => value && push(from, value)}>
          <SelectTrigger id="to-revision" aria-label="To revision" className="h-9 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {revisions.map((option, index) => (
              <SelectItem key={option.revision} value={option.revision}>
                {label(option, index)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
