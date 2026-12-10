"use client"

import * as React from "react"
import { cn } from "cn"

export type OutlineHeading = {
  id: string
  text: string
  level: number
}

export function DocumentOutlineRail({
  headings,
}: {
  headings: OutlineHeading[]
}) {
  const [activeId, setActiveId] = React.useState<string>(headings[0]?.id ?? "")
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    if (headings.length === 0) return
    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (elements.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id)
        }
      },
      { rootMargin: "-10% 0px -70% 0px", threshold: [0, 1] }
    )

    for (const el of elements) observer.observe(el)
    return () => observer.disconnect()
  }, [headings])

  if (headings.length < 2) return null

  return (
    <aside
      aria-label="Document outline"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
      className="pointer-events-none fixed right-3.5 top-36 z-20 hidden xl:flex xl:items-start"
    >
      {/* Floating Notion TOC popover revealed on hover or keyboard focus */}
      <div
        className={cn(
          "pointer-events-auto mr-2 w-[204px] origin-top-right rounded-[10px] border border-border bg-popover p-1.5 shadow-[0_8px_24px_rgba(15,15,15,0.08)] transition-[opacity,transform] duration-150 dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]",
          open
            ? "translate-x-0 scale-100 opacity-100"
            : "pointer-events-none translate-x-1 scale-[0.98] opacity-0"
        )}
      >
        <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
          Table of contents
        </p>
        <nav className="nocs-scroll flex max-h-[56vh] flex-col gap-0.5 overflow-y-auto">
          {headings.map((heading) => {
            const active = heading.id === activeId
            return (
              <a
                key={heading.id}
                href={`#${heading.id}`}
                dir="auto"
                onClick={() => setActiveId(heading.id)}
                className={cn(
                  "truncate rounded-[5px] px-2 py-1 text-[12.5px] leading-[1.35] transition-colors",
                  heading.level === 3 && "pl-4 text-[12px]",
                  active
                    ? "bg-accent-subtle/80 font-medium text-accent-subtle-foreground"
                    : "text-muted-foreground hover:bg-accent/70 hover:text-foreground"
                )}
              >
                {heading.text}
              </a>
            )
          })}
        </nav>
      </div>

      {/* Minimalist right-edge Notion tick-mark minimap */}
      <button
        type="button"
        aria-label="Show table of contents"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="pointer-events-auto flex min-h-6 min-w-6 cursor-pointer flex-col items-end gap-2.5 rounded-md px-1.5 py-2"
      >
        {headings.map((heading) => {
          const active = heading.id === activeId
          return (
            <span
              key={heading.id}
              aria-hidden="true"
              className={cn(
                "block h-[2px] rounded-full transition-[width,background-color] duration-150",
                heading.level === 3 ? "w-2.5" : "w-4",
                active ? "w-4 bg-primary" : "bg-foreground/20 hover:bg-foreground/45"
              )}
            />
          )
        })}
      </button>
    </aside>
  )
}
