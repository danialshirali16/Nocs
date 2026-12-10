"use client"

import * as React from "react"
import type { Editor } from "@tiptap/react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CopyIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react"
import { cn } from "cn"

import {
  TURN_INTO_ITEMS,
  type HoveredBlock,
} from "@/components/editor/tiptap/commands"

export function BlockActionsMenu({
  menuRef,
  editor,
  block,
  left,
  top,
  query,
  onQueryChange,
  turnIntoOpen,
  flipLeft,
  moveTargets,
  onOpenTurnInto,
  onScheduleCloseTurnInto,
  onCloseTurnIntoImmediately,
  onToggleTurnInto,
  onSelectBlockText,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onCloseMenu,
}: {
  menuRef: React.RefObject<HTMLDivElement | null>
  editor: Editor
  block: HoveredBlock
  left: number
  top: number
  query: string
  onQueryChange: (value: string) => void
  turnIntoOpen: boolean
  flipLeft: boolean
  moveTargets: { prevPos: number | null; nextEndPos: number | null } | null
  onOpenTurnInto: () => void
  onScheduleCloseTurnInto: () => void
  onCloseTurnIntoImmediately: () => void
  onToggleTurnInto: () => void
  onSelectBlockText: (block: HoveredBlock) => void
  onMoveBlock: (sourcePos: number, targetPos: number) => void
  onDuplicateBlock: (block: HoveredBlock) => void
  onDeleteBlock: (block: HoveredBlock) => void
  onCloseMenu: () => void
}) {
  const actionQuery = query.trim().toLowerCase()
  const showTurnIntoAction = !actionQuery || "turn into".includes(actionQuery)
  const showMoveUpAction = !actionQuery || "move up".includes(actionQuery)
  const showMoveDownAction = !actionQuery || "move down".includes(actionQuery)
  const showDuplicateAction = !actionQuery || "duplicate".includes(actionQuery)
  const showDeleteAction = !actionQuery || "delete".includes(actionQuery)
  const matchingTurnInto = actionQuery
    ? TURN_INTO_ITEMS.filter(
        (item) =>
          item.title.toLowerCase().includes(actionQuery) ||
          item.keywords.some((kw) => kw.includes(actionQuery))
      )
    : []

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Block actions menu"
      style={{ left, top }}
      className="fixed z-50 w-[236px] rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
    >
      <input
        type="text"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Search actions…"
        aria-label="Search block actions"
        autoFocus
        className="h-7 w-full rounded-[6px] border border-primary/70 bg-background px-2 text-[13px] text-foreground outline-none ring-2 ring-primary/20 placeholder:text-muted-foreground"
      />

      <div className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-muted-foreground">
        {block.label}
      </div>

      <div className="space-y-0.5">
        {showTurnIntoAction ? (
          <div
            className="relative"
            onMouseEnter={onOpenTurnInto}
            onMouseLeave={onScheduleCloseTurnInto}
          >
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={turnIntoOpen}
              onClick={onToggleTurnInto}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault()
                  onOpenTurnInto()
                } else if (event.key === "ArrowLeft") {
                  event.preventDefault()
                  onCloseTurnIntoImmediately()
                }
              }}
              className={cn(
                "flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent",
                turnIntoOpen && "bg-accent"
              )}
            >
              <RefreshCwIcon className="size-3.5 text-muted-foreground" />
              <span className="min-w-0 flex-1">Turn into</span>
              <ChevronRightIcon className="size-3.5 text-muted-foreground" />
            </button>
            {turnIntoOpen ? (
              <div
                className={cn(
                  "absolute top-0 z-50",
                  flipLeft ? "right-full pr-1.5" : "left-full pl-1.5"
                )}
              >
                <div
                  role="menu"
                  aria-label="Turn block into"
                  className="nocs-scroll max-h-72 w-[196px] overscroll-contain overflow-y-auto rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
                >
                  {TURN_INTO_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectBlockText(block)
                        item.run(editor)
                        onCloseMenu()
                        onCloseTurnIntoImmediately()
                      }}
                      className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent"
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {matchingTurnInto.map((item) => (
          <button
            key={`quick-${item.id}`}
            type="button"
            role="menuitem"
            onMouseEnter={onCloseTurnIntoImmediately}
            onClick={() => {
              onSelectBlockText(block)
              item.run(editor)
              onCloseMenu()
            }}
            className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent"
          >
            <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
              {item.icon}
            </span>
            <span className="min-w-0 flex-1 truncate">Turn into {item.title}</span>
          </button>
        ))}

        {showMoveUpAction ? (
          <button
            type="button"
            role="menuitem"
            disabled={moveTargets?.prevPos === null}
            onMouseEnter={onCloseTurnIntoImmediately}
            onClick={() => {
              if (moveTargets?.prevPos !== null && moveTargets !== null) {
                onMoveBlock(block.pos, moveTargets.prevPos)
                onCloseMenu()
              }
            }}
            className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-45"
          >
            <ArrowUpIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">Move up</span>
          </button>
        ) : null}

        {showMoveDownAction ? (
          <button
            type="button"
            role="menuitem"
            disabled={moveTargets?.nextEndPos === null}
            onMouseEnter={onCloseTurnIntoImmediately}
            onClick={() => {
              if (moveTargets?.nextEndPos !== null && moveTargets !== null) {
                onMoveBlock(block.pos, moveTargets.nextEndPos)
                onCloseMenu()
              }
            }}
            className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-45"
          >
            <ArrowDownIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">Move down</span>
          </button>
        ) : null}

        {showDuplicateAction ? (
          <button
            type="button"
            role="menuitem"
            onMouseEnter={onCloseTurnIntoImmediately}
            onClick={() => onDuplicateBlock(block)}
            className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent"
          >
            <CopyIcon className="size-3.5 text-muted-foreground" />
            <span className="min-w-0 flex-1">Duplicate</span>
          </button>
        ) : null}

        {showDeleteAction ? (
          <button
            type="button"
            role="menuitem"
            onMouseEnter={onCloseTurnIntoImmediately}
            onClick={() => onDeleteBlock(block)}
            className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2Icon className="size-3.5 text-muted-foreground" />
            <span className="min-w-0 flex-1">Delete</span>
            <span className="text-[11px] text-muted-foreground">Del</span>
          </button>
        ) : null}
      </div>

      <div className="mt-1.5 border-t border-border/80 px-2 pb-0.5 pt-1.5 text-[11.5px] text-muted-foreground">
        {block.words} {block.words === 1 ? "word" : "words"}, {block.chars}{" "}
        {block.chars === 1 ? "character" : "characters"}
      </div>
    </div>
  )
}
