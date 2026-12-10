"use client"

import * as React from "react"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import { GripVerticalIcon, PlusIcon } from "lucide-react"

import { BlockActionsMenu } from "@/components/editor/tiptap/block-actions-menu"
import { SelectionBubbleToolbar } from "@/components/editor/tiptap/bubble-toolbar"
import {
  SLASH_COMMANDS,
  collectTopLevelBlocks,
  detectBubble,
  detectSlash,
  type BlockCommand,
  type BubbleState,
  type DragState,
  type HoveredBlock,
  type SlashState,
} from "@/components/editor/tiptap/commands"
import { EditorLinkDialog } from "@/components/editor/tiptap/link-dialog"
import { SlashCommandMenu } from "@/components/editor/tiptap/slash-menu"
import { editorExtensions } from "@/lib/editor-extensions"
import { cn } from "cn"

export type TiptapEditorHandle = {
  focusStart: () => void
}

export const TiptapEditor = React.forwardRef<
  TiptapEditorHandle,
  {
    initialMarkdown: string
    onChange: (markdown: string) => void
  }
>(function TiptapEditor({ initialMarkdown, onChange }, ref) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const blockMenuRef = React.useRef<HTMLDivElement>(null)
  const [linkOpen, setLinkOpen] = React.useState(false)
  const [linkUrl, setLinkUrl] = React.useState("")
  const [slash, setSlash] = React.useState<SlashState | null>(null)
  const [slashIndex, setSlashIndex] = React.useState(0)
  const [bubble, setBubble] = React.useState<BubbleState | null>(null)
  const [turnIntoOpen, setTurnIntoOpen] = React.useState(false)

  // Left-gutter Notion block handle, drag-and-drop & searchable action menu
  const [hoveredBlock, setHoveredBlock] = React.useState<HoveredBlock | null>(null)
  const [dragState, setDragState] = React.useState<DragState | null>(null)
  const [blockMenu, setBlockMenu] = React.useState<{
    block: HoveredBlock
    left: number
    top: number
  } | null>(null)
  const [blockActionQuery, setBlockActionQuery] = React.useState("")
  const [blockTurnIntoOpen, setBlockTurnIntoOpen] = React.useState(false)

  const slashRef = React.useRef<SlashState | null>(null)
  const slashIndexRef = React.useRef(0)
  const filteredRef = React.useRef<BlockCommand[]>(SLASH_COMMANDS)
  const dragCleanupRef = React.useRef<(() => void) | null>(null)
  const turnIntoCloseTimerRef = React.useRef<number | null>(null)
  const blockTurnIntoCloseTimerRef = React.useRef<number | null>(null)
  const initialSerializedRef = React.useRef<string | null>(null)
  const userEditedRef = React.useRef(false)

  const clearTurnIntoCloseTimer = React.useCallback(() => {
    if (turnIntoCloseTimerRef.current !== null) {
      window.clearTimeout(turnIntoCloseTimerRef.current)
      turnIntoCloseTimerRef.current = null
    }
  }, [])

  const openBubbleTurnInto = React.useCallback(() => {
    clearTurnIntoCloseTimer()
    setTurnIntoOpen(true)
  }, [clearTurnIntoCloseTimer])

  const closeBubbleTurnIntoImmediately = React.useCallback(() => {
    clearTurnIntoCloseTimer()
    setTurnIntoOpen(false)
  }, [clearTurnIntoCloseTimer])

  const scheduleCloseBubbleTurnInto = React.useCallback(() => {
    clearTurnIntoCloseTimer()
    turnIntoCloseTimerRef.current = window.setTimeout(() => {
      turnIntoCloseTimerRef.current = null
      setTurnIntoOpen(false)
    }, 150)
  }, [clearTurnIntoCloseTimer])

  const clearBlockTurnIntoCloseTimer = React.useCallback(() => {
    if (blockTurnIntoCloseTimerRef.current !== null) {
      window.clearTimeout(blockTurnIntoCloseTimerRef.current)
      blockTurnIntoCloseTimerRef.current = null
    }
  }, [])

  const openBlockTurnInto = React.useCallback(() => {
    clearBlockTurnIntoCloseTimer()
    setBlockTurnIntoOpen(true)
  }, [clearBlockTurnIntoCloseTimer])

  const closeBlockTurnIntoImmediately = React.useCallback(() => {
    clearBlockTurnIntoCloseTimer()
    setBlockTurnIntoOpen(false)
  }, [clearBlockTurnIntoCloseTimer])

  const scheduleCloseBlockTurnInto = React.useCallback(() => {
    clearBlockTurnIntoCloseTimer()
    blockTurnIntoCloseTimerRef.current = window.setTimeout(() => {
      blockTurnIntoCloseTimerRef.current = null
      setBlockTurnIntoOpen(false)
    }, 150)
  }, [clearBlockTurnIntoCloseTimer])

  React.useEffect(() => {
    return () => {
      clearTurnIntoCloseTimer()
      clearBlockTurnIntoCloseTimer()
      dragCleanupRef.current?.()
    }
  }, [clearTurnIntoCloseTimer, clearBlockTurnIntoCloseTimer])

  const filteredCommands = React.useMemo(() => {
    const q = slash?.query.trim().toLowerCase() ?? ""
    if (!q) return SLASH_COMMANDS
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.title.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.keywords.some((kw) => kw.includes(q))
    )
  }, [slash])

  React.useEffect(() => {
    slashRef.current = slash
    filteredRef.current = filteredCommands
  }, [slash, filteredCommands])

  React.useEffect(() => {
    slashIndexRef.current = slashIndex
  }, [slashIndex])

  React.useEffect(() => {
    if (!blockMenu) return
    function close(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return
      if (
        event instanceof MouseEvent &&
        blockMenuRef.current &&
        blockMenuRef.current.contains(event.target as Node)
      ) {
        return
      }
      setBlockMenu(null)
      setBlockTurnIntoOpen(false)
      setBlockActionQuery("")
    }
    window.addEventListener("mousedown", close)
    window.addEventListener("keydown", close)
    return () => {
      window.removeEventListener("mousedown", close)
      window.removeEventListener("keydown", close)
    }
  }, [blockMenu])

  const editor = useEditor({
    extensions: editorExtensions(),
    content: initialMarkdown,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "reading max-w-none outline-none",
        dir: "auto",
        "aria-label": "Visual Markdown editor",
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Escape") {
          if (slashRef.current) {
            event.preventDefault()
            setSlash(null)
            return true
          }
          setTurnIntoOpen(false)
          setBubble(null)
        }
        const currentSlash = slashRef.current
        if (!currentSlash) return false
        const list = filteredRef.current
        if (list.length === 0) return false
        if (event.key === "ArrowDown") {
          event.preventDefault()
          setSlashIndex((i) => (i + 1) % list.length)
          return true
        }
        if (event.key === "ArrowUp") {
          event.preventDefault()
          setSlashIndex((i) => (i - 1 + list.length) % list.length)
          return true
        }
        if (event.key === "Enter") {
          event.preventDefault()
          const picked = list[Math.min(slashIndexRef.current, list.length - 1)]
          if (picked && editor) {
            editor
              .chain()
              .focus()
              .deleteRange({ from: currentSlash.from, to: currentSlash.to })
              .run()
            picked.run(editor)
          }
          setSlash(null)
          return true
        }
        return false
      },
    },
    onCreate: ({ editor: instance }) => {
      initialSerializedRef.current = instance.getMarkdown()
    },
    onUpdate: ({ editor: instance, transaction }) => {
      if (transaction.docChanged) {
        const nextMarkdown = instance.getMarkdown()
        if (
          !userEditedRef.current &&
          (transaction.getMeta("addToHistory") === false ||
            nextMarkdown === initialSerializedRef.current)
        ) {
          initialSerializedRef.current = nextMarkdown
        } else {
          userEditedRef.current = true
          onChange(nextMarkdown)
        }
      }
      const nextSlash = detectSlash(instance)
      setSlash(nextSlash)
      setSlashIndex(0)
      if (nextSlash) {
        setBubble(null)
        setTurnIntoOpen(false)
      } else {
        const nextBubble = detectBubble(instance)
        setBubble(nextBubble)
        if (!nextBubble) setTurnIntoOpen(false)
      }
    },
    onSelectionUpdate: ({ editor: instance }) => {
      const nextSlash = detectSlash(instance)
      setSlash(nextSlash)
      if (!nextSlash) {
        const nextBubble = detectBubble(instance)
        setBubble(nextBubble)
        if (!nextBubble) setTurnIntoOpen(false)
      } else {
        setBubble(null)
        setTurnIntoOpen(false)
      }
    },
  })

  React.useImperativeHandle(
    ref,
    () => ({
      focusStart: () => {
        editor?.commands.focus("start")
      },
    }),
    [editor]
  )

  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) => ({
      bold: instance?.isActive("bold") ?? false,
      italic: instance?.isActive("italic") ?? false,
      strike: instance?.isActive("strike") ?? false,
      code: instance?.isActive("code") ?? false,
      link: instance?.isActive("link") ?? false,
      h1: instance?.isActive("heading", { level: 1 }) ?? false,
      h2: instance?.isActive("heading", { level: 2 }) ?? false,
      h3: instance?.isActive("heading", { level: 3 }) ?? false,
      bulletList: instance?.isActive("bulletList") ?? false,
      orderedList: instance?.isActive("orderedList") ?? false,
      taskList: instance?.isActive("taskList") ?? false,
      blockquote: instance?.isActive("blockquote") ?? false,
      codeBlock: instance?.isActive("codeBlock") ?? false,
    }),
  })

  function handlePointerMove(event: React.MouseEvent<HTMLDivElement>) {
    if (!editor || blockMenu || dragState || !containerRef.current) return
    try {
      const containerRect = containerRef.current.getBoundingClientRect()
      const blocks = collectTopLevelBlocks(editor, containerRect)
      if (blocks.length === 0) return

      let matched = blocks.find(
        (b) => event.clientY >= b.rectTop - 4 && event.clientY <= b.rectBottom + 4
      )
      if (!matched) {
        let bestDist = 16
        for (const b of blocks) {
          const dist =
            event.clientY < b.rectTop
              ? b.rectTop - event.clientY
              : event.clientY > b.rectBottom
                ? event.clientY - b.rectBottom
                : 0
          if (dist < bestDist) {
            bestDist = dist
            matched = b
          }
        }
      }
      if (!matched) return

      const nextBlock: HoveredBlock = {
        pos: matched.pos,
        nodeSize: matched.nodeSize,
        top: matched.top,
        height: matched.height,
        label: matched.label,
        words: matched.words,
        chars: matched.chars,
      }
      setHoveredBlock((prev) =>
        prev &&
        prev.pos === nextBlock.pos &&
        prev.nodeSize === nextBlock.nodeSize &&
        Math.abs(prev.top - nextBlock.top) < 2
          ? prev
          : nextBlock
      )
    } catch {
      // Ignore transient DOM measurements during edits.
    }
  }

  if (!editor) {
    return <div className="h-96 animate-pulse rounded-[6px] bg-muted/60" />
  }

  const chain = () => editor.chain().focus()

  function executeSlash(cmd: BlockCommand) {
    if (!editor) return
    if (slash) {
      editor.chain().focus().deleteRange({ from: slash.from, to: slash.to }).run()
    }
    cmd.run(editor)
    setSlash(null)
  }

  function openLinkDialog() {
    if (!editor) return
    const existing = editor.getAttributes("link").href
    setLinkUrl(typeof existing === "string" ? existing : "")
    setLinkOpen(true)
  }

  function applyLink(event: React.FormEvent) {
    event.preventDefault()
    if (!editor) return
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      chain().extendMarkRange("link").unsetLink().run()
    } else {
      const href = /^https?:\/\/|^mailto:|^\//.test(trimmed) ? trimmed : `https://${trimmed}`
      chain().extendMarkRange("link").setLink({ href }).run()
    }
    setLinkOpen(false)
  }

  function addBlockBelow(block: HoveredBlock) {
    if (!editor) return
    const insertAt = block.pos + block.nodeSize
    editor
      .chain()
      .focus()
      .insertContentAt(insertAt, { type: "paragraph", content: [{ type: "text", text: "/" }] })
      .setTextSelection(insertAt + 2)
      .run()
  }

  function openBlockActions(block: HoveredBlock, triggerEl: HTMLElement) {
    const rect = triggerEl.getBoundingClientRect()
    const menuWidth = 236
    const left = Math.max(
      16,
      rect.left - menuWidth - 8 > 16
        ? rect.left - menuWidth - 8
        : Math.min(rect.right + 8, window.innerWidth - menuWidth - 16)
    )
    const top = Math.min(Math.max(56, rect.top - 12), Math.max(56, window.innerHeight - 310))
    setBlockActionQuery("")
    closeBlockTurnIntoImmediately()
    setBlockMenu({ block, left, top })
  }

  function handleBlockHandlePointerDown(
    event: React.PointerEvent<HTMLButtonElement>,
    block: HoveredBlock
  ) {
    if (!editor || !containerRef.current) return
    if (event.pointerType === "mouse" && event.button !== 0) return
    event.preventDefault()

    const triggerEl = event.currentTarget
    const startX = event.clientX
    const startY = event.clientY
    const sourcePos = block.pos
    const sourceEndPos = block.pos + block.nodeSize
    const wasMenuOpenOnSameBlock = blockMenu?.block.pos === block.pos

    let hasDragged = false
    let latestTargetPos = sourcePos
    const prevUserSelect = document.body.style.userSelect
    const prevCursor = document.body.style.cursor

    function computeDropTarget(clientY: number) {
      if (!editor || !containerRef.current) return null
      const containerRect = containerRef.current.getBoundingClientRect()
      const blocks = collectTopLevelBlocks(editor, containerRect)
      if (blocks.length === 0) return null

      let targetPos = blocks[blocks.length - 1]!.endPos
      let indicatorTop = blocks[blocks.length - 1]!.bottom + 4
      for (let i = 0; i < blocks.length; i += 1) {
        const b = blocks[i]!
        const midY = b.rectTop + b.height / 2
        if (clientY < midY) {
          targetPos = b.pos
          indicatorTop = i === 0 ? Math.max(0, b.top - 4) : (blocks[i - 1]!.bottom + b.top) / 2
          break
        }
      }
      const sourceMeasured = blocks.find((b) => b.pos === sourcePos)
      return {
        targetPos,
        indicatorTop,
        sourceTop: sourceMeasured?.top ?? block.top,
        sourceHeight: sourceMeasured?.height ?? block.height,
        isNoOp: targetPos === sourcePos || targetPos === sourceEndPos,
      }
    }

    function cleanup() {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
      window.removeEventListener("pointercancel", onCancel)
      window.removeEventListener("keydown", onKeyDown)
      document.body.style.userSelect = prevUserSelect
      document.body.style.cursor = prevCursor
      dragCleanupRef.current = null
      setDragState(null)
    }

    function onKeyDown(keyEvent: KeyboardEvent) {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault()
        cleanup()
      }
    }

    function onMove(moveEvent: PointerEvent) {
      const dist = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY)
      if (!hasDragged) {
        if (dist <= 4) return
        hasDragged = true
        setBlockMenu(null)
        closeBlockTurnIntoImmediately()
        setBubble(null)
        closeBubbleTurnIntoImmediately()
        setSlash(null)
        document.body.style.userSelect = "none"
        document.body.style.cursor = "grabbing"
      }

      if (moveEvent.clientY < 64) {
        window.scrollBy(0, -10)
      } else if (moveEvent.clientY > window.innerHeight - 64) {
        window.scrollBy(0, 10)
      }

      const drop = computeDropTarget(moveEvent.clientY)
      if (!drop) return
      latestTargetPos = drop.targetPos
      setDragState({
        sourcePos,
        sourceEndPos,
        sourceTop: drop.sourceTop,
        sourceHeight: drop.sourceHeight,
        targetPos: drop.targetPos,
        indicatorTop: drop.indicatorTop,
        isNoOp: drop.isNoOp,
      })
    }

    function onCancel() {
      cleanup()
    }

    function onUp() {
      const dragged = hasDragged
      const targetPos = latestTargetPos
      cleanup()

      if (!dragged) {
        if (wasMenuOpenOnSameBlock) {
          setBlockMenu(null)
          closeBlockTurnIntoImmediately()
        } else {
          openBlockActions(block, triggerEl)
        }
        return
      }

      if (!editor) return
      if (moveTopLevelBlock(sourcePos, targetPos)) {
        setHoveredBlock(null)
      }
    }

    dragCleanupRef.current?.()
    dragCleanupRef.current = cleanup
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    window.addEventListener("pointercancel", onCancel)
    window.addEventListener("keydown", onKeyDown)
  }

  function moveTopLevelBlock(sourcePos: number, targetPos: number): boolean {
    if (!editor) return false
    const { state: pmState, dispatch } = editor.view
    const movingNode = pmState.doc.nodeAt(sourcePos)
    if (!movingNode) return false

    const from = sourcePos
    const to = sourcePos + movingNode.nodeSize
    if (targetPos === from || targetPos === to) return false

    const tr = pmState.tr
    if (targetPos > from) {
      tr.insert(targetPos, movingNode)
      tr.delete(from, to)
    } else {
      tr.delete(from, to)
      tr.insert(targetPos, movingNode)
    }
    dispatch(tr.scrollIntoView())
    return true
  }

  function getAdjacentBlockTargets(blockPos: number): {
    prevPos: number | null
    nextEndPos: number | null
  } {
    if (!editor) return { prevPos: null, nextEndPos: null }
    const spans: Array<{ pos: number; endPos: number }> = []
    editor.state.doc.forEach((node, offset) => {
      spans.push({ pos: offset, endPos: offset + node.nodeSize })
    })
    const idx = spans.findIndex((span) => span.pos === blockPos)
    if (idx === -1) return { prevPos: null, nextEndPos: null }
    return {
      prevPos: idx > 0 ? spans[idx - 1]!.pos : null,
      nextEndPos: idx < spans.length - 1 ? spans[idx + 1]!.endPos : null,
    }
  }

  function selectBlockText(block: HoveredBlock) {
    if (!editor) return
    const inside = Math.min(block.pos + 1, editor.state.doc.content.size)
    editor.chain().focus().setTextSelection(inside).run()
  }

  function duplicateBlock(block: HoveredBlock) {
    if (!editor) return
    const node = editor.state.doc.nodeAt(block.pos)
    if (!node) return
    const insertAt = block.pos + block.nodeSize
    editor.chain().focus().insertContentAt(insertAt, node.toJSON()).run()
    setBlockMenu(null)
    setHoveredBlock(null)
  }

  function deleteBlock(block: HoveredBlock) {
    if (!editor) return
    editor
      .chain()
      .focus()
      .deleteRange({ from: block.pos, to: block.pos + block.nodeSize })
      .run()
    setBlockMenu(null)
    setHoveredBlock(null)
  }

  const activeBlock = blockMenu?.block ?? hoveredBlock
  const blockMoveTargets = blockMenu ? getAdjacentBlockTargets(blockMenu.block.pos) : null
  const bubbleFlipLeft =
    bubble !== null && typeof window !== "undefined" && bubble.left + 204 + 212 > window.innerWidth
  const blockMenuFlipLeft =
    blockMenu !== null &&
    typeof window !== "undefined" &&
    blockMenu.left + 236 + 208 > window.innerWidth

  return (
    <div
      ref={containerRef}
      data-dragging-block={dragState ? "true" : undefined}
      onMouseMove={handlePointerMove}
      onMouseLeave={() => {
        if (!blockMenu && !dragState) setHoveredBlock(null)
      }}
      className="nocs-tiptap relative -ml-12 pl-12"
    >
      {/* Subtle Notion blue highlight behind the block while its handle menu is open or while dragging */}
      {blockMenu ? (
        <div
          aria-hidden="true"
          style={{
            top: blockMenu.block.top - 3,
            height: blockMenu.block.height + 6,
          }}
          className="pointer-events-none absolute -right-2 left-10 z-0 rounded-[4px] bg-primary/14 dark:bg-primary/22"
        />
      ) : null}

      {dragState ? (
        <>
          <div
            aria-hidden="true"
            style={{
              top: dragState.sourceTop - 3,
              height: dragState.sourceHeight + 6,
            }}
            className="pointer-events-none absolute -right-2 left-10 z-0 rounded-[4px] border border-dashed border-primary/45 bg-primary/10"
          />
          <div
            aria-hidden="true"
            data-drop-indicator="true"
            style={{ top: dragState.indicatorTop }}
            className={cn(
              "pointer-events-none absolute -right-2 left-10 z-30 flex items-center transition-opacity",
              dragState.isNoOp ? "opacity-35" : "opacity-100"
            )}
          >
            <span className="-ml-1 size-2 rounded-full bg-primary" />
            <span className="h-[2px] flex-1 rounded-full bg-primary" />
          </div>
        </>
      ) : null}

      {/* Left-gutter Notion '+' and '⋮⋮' block controls (inside hoverable gutter) */}
      {activeBlock ? (
        <div
          style={{ top: Math.max(0, (dragState?.sourceTop ?? activeBlock.top) + 2) }}
          className="absolute left-1 z-20 hidden items-center gap-0.5 sm:flex"
        >
          <button
            type="button"
            aria-label="Add block below"
            title="Click to add block below"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => addBlockBelow(activeBlock)}
            className="inline-flex size-5 items-center justify-center rounded-[4px] text-muted-foreground/65 transition-colors hover:bg-accent hover:text-foreground"
          >
            <PlusIcon className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label="Block actions"
            title="Drag to move · Click for block actions"
            onPointerDown={(event) => handleBlockHandlePointerDown(event, activeBlock)}
            onClick={(event) => {
              if (event.detail === 0) {
                openBlockActions(activeBlock, event.currentTarget)
              }
            }}
            className={cn(
              "inline-flex h-5 w-4 touch-none cursor-grab items-center justify-center rounded-[4px] text-muted-foreground/65 transition-colors hover:bg-accent hover:text-foreground active:cursor-grabbing",
              (blockMenu || dragState) && "bg-accent text-foreground"
            )}
          >
            <GripVerticalIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      <EditorContent editor={editor} className="reading relative z-10 max-w-none pb-28" />

      {bubble ? (
        <SelectionBubbleToolbar
          editor={editor}
          bubble={bubble}
          state={state}
          turnIntoOpen={turnIntoOpen}
          bubbleFlipLeft={bubbleFlipLeft}
          onOpenTurnInto={openBubbleTurnInto}
          onScheduleCloseTurnInto={scheduleCloseBubbleTurnInto}
          onCloseTurnIntoImmediately={closeBubbleTurnIntoImmediately}
          onToggleTurnInto={() => {
            clearTurnIntoCloseTimer()
            setTurnIntoOpen((value) => !value)
          }}
          onOpenLinkDialog={openLinkDialog}
        />
      ) : null}

      {blockMenu ? (
        <BlockActionsMenu
          menuRef={blockMenuRef}
          editor={editor}
          block={blockMenu.block}
          left={blockMenu.left}
          top={blockMenu.top}
          query={blockActionQuery}
          onQueryChange={setBlockActionQuery}
          turnIntoOpen={blockTurnIntoOpen}
          flipLeft={blockMenuFlipLeft}
          moveTargets={blockMoveTargets}
          onOpenTurnInto={openBlockTurnInto}
          onScheduleCloseTurnInto={scheduleCloseBlockTurnInto}
          onCloseTurnIntoImmediately={closeBlockTurnIntoImmediately}
          onToggleTurnInto={() => {
            clearBlockTurnIntoCloseTimer()
            setBlockTurnIntoOpen((value) => !value)
          }}
          onSelectBlockText={selectBlockText}
          onMoveBlock={(sourcePos, targetPos) => {
            moveTopLevelBlock(sourcePos, targetPos)
            setHoveredBlock(null)
          }}
          onDuplicateBlock={duplicateBlock}
          onDeleteBlock={deleteBlock}
          onCloseMenu={() => setBlockMenu(null)}
        />
      ) : null}

      {slash ? (
        <SlashCommandMenu
          slash={slash}
          commands={filteredCommands}
          activeIndex={slashIndex}
          onSelectIndex={setSlashIndex}
          onExecute={executeSlash}
        />
      ) : null}

      <EditorLinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        url={linkUrl}
        onUrlChange={setLinkUrl}
        onSubmit={applyLink}
      />
    </div>
  )
})
