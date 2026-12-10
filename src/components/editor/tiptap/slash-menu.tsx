"use client"

import { cn } from "cn"

import type { BlockCommand, SlashState } from "@/components/editor/tiptap/commands"

export function SlashCommandMenu({
  slash,
  commands,
  activeIndex,
  onSelectIndex,
  onExecute,
}: {
  slash: SlashState
  commands: BlockCommand[]
  activeIndex: number
  onSelectIndex: (index: number) => void
  onExecute: (cmd: BlockCommand) => void
}) {
  return (
    <div
      role="listbox"
      aria-label="Slash commands"
      style={{ left: slash.left, top: slash.top }}
      onMouseDown={(event) => event.preventDefault()}
      className="nocs-scroll fixed z-50 max-h-72 w-[256px] overscroll-contain overflow-y-auto rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
    >
      <p className="px-2 py-1 text-[11.5px] font-medium text-muted-foreground">Basic blocks</p>
      {commands.length === 0 ? (
        <p className="px-2 py-3 text-xs text-muted-foreground">No matching blocks</p>
      ) : (
        commands.map((cmd, index) => {
          const active = index === Math.min(activeIndex, commands.length - 1)
          return (
            <button
              key={cmd.id}
              type="button"
              role="option"
              aria-selected={active}
              onPointerMove={() => onSelectIndex(index)}
              onClick={() => onExecute(cmd)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left transition-colors",
                active ? "bg-accent text-foreground" : "hover:bg-accent/70"
              )}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-[5px] border border-border/90 bg-background text-muted-foreground">
                {cmd.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium leading-4 text-foreground">
                  {cmd.title}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {cmd.description}
                </span>
              </span>
            </button>
          )
        })
      )}
    </div>
  )
}
