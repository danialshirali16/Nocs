"use client"

import * as React from "react"
import Link from "next/link"
import { HelpCircleIcon, KeyRoundIcon, KeyboardIcon, FileCode2Icon } from "lucide-react"

import { PlatformKbd } from "@/components/shared/platform-kbd"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Kbd } from "@/components/ui/kbd"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

const SHORTCUTS: Array<{ label: string; keys: React.ReactNode }> = [
  { label: "Quick search & jump", keys: <PlatformKbd keyName="K" /> },
  { label: "Edit current document", keys: <Kbd>E</Kbd> },
  { label: "Save changes", keys: <PlatformKbd keyName="S" /> },
  { label: "Exit clean inline edit", keys: <Kbd>Esc</Kbd> },
  { label: "Toggle sidebar", keys: <Kbd>[</Kbd> },
]

export function HelpShortcutsDialog({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Help and keyboard shortcuts"
              onClick={() => setOpen(true)}
              className="size-7 rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
            >
              <HelpCircleIcon className="size-4" />
            </Button>
          }
        />
        <TooltipContent side="top">Shortcuts & help</TooltipContent>
      </Tooltip>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-panel sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyboardIcon className="size-4 text-primary" aria-hidden="true" />
              Shortcuts & workspace guide
            </DialogTitle>
            <DialogDescription>
              Documents stay pure UTF-8 Markdown on disk, with every save recorded as a Git
              revision.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y divide-border/75 rounded-lg border border-border">
            {SHORTCUTS.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-4 px-3 py-2 text-[13px]"
              >
                <span className="text-foreground">{row.label}</span>
                <span className="shrink-0">{row.keys}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-lg border border-border/80 bg-muted/50 px-3.5 py-3 text-[12.5px] leading-5 text-muted-foreground">
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              <FileCode2Icon className="size-3.5 text-primary" aria-hidden="true" />
              Inline editing & Markdown fidelity
            </p>
            <p>
              On desktop, click any paragraph or heading in an editable document to edit in place.
              Documents with unsupported Markdown syntax automatically open in Raw Markdown so
              nothing is lost.
            </p>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Link
              href="/settings/tokens"
              onClick={() => {
                setOpen(false)
                onNavigate?.()
              }}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-primary hover:underline"
            >
              <KeyRoundIcon className="size-3.5" aria-hidden="true" />
              Connect an MCP agent
            </Link>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
