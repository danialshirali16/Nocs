"use client"

import type { Editor } from "@tiptap/react"
import {
  BoldIcon,
  CheckIcon,
  ChevronRightIcon,
  Code2Icon,
  ItalicIcon,
  Link2Icon,
  PilcrowIcon,
  RemoveFormattingIcon,
  StrikethroughIcon,
} from "lucide-react"
import { cn } from "cn"

import {
  TURN_INTO_ITEMS,
  activeBlockLabel,
  type BubbleState,
  type EditorMarkState,
} from "@/components/editor/tiptap/commands"

export function SelectionBubbleToolbar({
  editor,
  bubble,
  state,
  turnIntoOpen,
  bubbleFlipLeft,
  onOpenTurnInto,
  onScheduleCloseTurnInto,
  onCloseTurnIntoImmediately,
  onToggleTurnInto,
  onOpenLinkDialog,
}: {
  editor: Editor
  bubble: BubbleState
  state: EditorMarkState
  turnIntoOpen: boolean
  bubbleFlipLeft: boolean
  onOpenTurnInto: () => void
  onScheduleCloseTurnInto: () => void
  onCloseTurnIntoImmediately: () => void
  onToggleTurnInto: () => void
  onOpenLinkDialog: () => void
}) {
  const chain = () => editor.chain().focus()

  return (
    <div
      role="toolbar"
      aria-label="Selection formatting"
      style={{ left: bubble.left, top: bubble.top }}
      onMouseDown={(event) => event.preventDefault()}
      className="fixed z-40 w-[204px] rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
    >
      <div
        className="relative"
        onMouseEnter={onOpenTurnInto}
        onMouseLeave={onScheduleCloseTurnInto}
      >
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={turnIntoOpen}
          onClick={onToggleTurnInto}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault()
              onOpenTurnInto()
            } else if (event.key === "ArrowLeft" || event.key === "Escape") {
              onCloseTurnIntoImmediately()
            }
          }}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-accent",
            turnIntoOpen && "bg-accent"
          )}
        >
          <PilcrowIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{activeBlockLabel(state)}</span>
          <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        </button>

        {turnIntoOpen ? (
          <div
            className={cn(
              "absolute top-0 z-50",
              bubbleFlipLeft ? "right-full pr-1.5" : "left-full pl-1.5"
            )}
          >
            <div
              role="menu"
              aria-label="Turn into"
              className="nocs-scroll max-h-80 w-[200px] overscroll-contain overflow-y-auto rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
            >
              {TURN_INTO_ITEMS.map((item) => {
                const active = item.isActive?.(editor) ?? false
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      item.run(editor)
                      onCloseTurnIntoImmediately()
                    }}
                    className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent"
                  >
                    <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {active ? <CheckIcon className="size-3.5 shrink-0 text-foreground" /> : null}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="my-1.5 h-px bg-border/80" />

      <div className="grid grid-cols-6 gap-0.5" onMouseEnter={onCloseTurnIntoImmediately}>
        <button
          type="button"
          aria-label="Bold selection"
          title="Bold (⌘B)"
          onClick={() => chain().toggleBold().run()}
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-[5px] text-foreground/85 transition-colors hover:bg-accent",
            state?.bold && "bg-accent-subtle text-accent-subtle-foreground"
          )}
        >
          <BoldIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Italic selection"
          title="Italic (⌘I)"
          onClick={() => chain().toggleItalic().run()}
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-[5px] text-foreground/85 transition-colors hover:bg-accent",
            state?.italic && "bg-accent-subtle text-accent-subtle-foreground"
          )}
        >
          <ItalicIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Strikethrough selection"
          title="Strikethrough"
          onClick={() => chain().toggleStrike().run()}
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-[5px] text-foreground/85 transition-colors hover:bg-accent",
            state?.strike && "bg-accent-subtle text-accent-subtle-foreground"
          )}
        >
          <StrikethroughIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Code selection"
          title="Inline code"
          onClick={() => chain().toggleCode().run()}
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-[5px] text-foreground/85 transition-colors hover:bg-accent",
            state?.code && "bg-accent-subtle text-accent-subtle-foreground"
          )}
        >
          <Code2Icon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Link selection"
          title="Link"
          onClick={onOpenLinkDialog}
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-[5px] text-foreground/85 transition-colors hover:bg-accent",
            state?.link && "bg-accent-subtle text-accent-subtle-foreground"
          )}
        >
          <Link2Icon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Clear formatting"
          title="Clear formatting"
          onClick={() => chain().unsetAllMarks().run()}
          className="inline-flex h-7 items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <RemoveFormattingIcon className="size-3.5" />
        </button>
      </div>
    </div>
  )
}
