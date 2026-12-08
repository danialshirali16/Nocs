"use client"

import * as React from "react"
import { ChevronDownIcon, ListIcon } from "lucide-react"

import type { OutlineHeading } from "@/components/documents/document-outline-rail"
import { cn } from "cn"

export function MobileSectionJump({
  headings,
}: {
  headings: OutlineHeading[]
}) {
  const [open, setOpen] = React.useState(false)
  const listId = React.useId()

  if (headings.length < 2) return null

  return (
    <div className="mt-4 xl:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false)
        }}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-[13px] font-medium text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ListIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate">Jump to section</span>
          <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
            {headings.length}
          </span>
        </span>
        <ChevronDownIcon
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <nav
          id={listId}
          aria-label="Jump to section"
          className="mt-1.5 flex flex-col gap-0.5 rounded-lg border border-border bg-popover p-1.5"
        >
          {headings.map((heading) => (
            <a
              key={heading.id}
              href={`#${heading.id}`}
              dir="auto"
              onClick={() => setOpen(false)}
              className={cn(
                "truncate rounded-[5px] px-2.5 py-1.5 text-[13px] leading-[1.35] text-foreground transition-colors hover:bg-accent",
                heading.level === 3 && "pl-5 text-[12.5px] text-muted-foreground"
              )}
            >
              {heading.text}
            </a>
          ))}
        </nav>
      ) : null}
    </div>
  )
}
