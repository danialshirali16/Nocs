"use client"

import * as React from "react"
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BoldIcon,
  CheckIcon,
  ChevronRightIcon,
  Code2Icon,
  CopyIcon,
  GripVerticalIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  MinusIcon,
  PilcrowIcon,
  PlusIcon,
  QuoteIcon,
  RefreshCwIcon,
  RemoveFormattingIcon,
  SquareCodeIcon,
  StrikethroughIcon,
  Table2Icon,
  Trash2Icon,
  TypeIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { editorExtensions } from "@/lib/editor-extensions"
import { cn } from "cn"

export type TiptapEditorHandle = {
  focusStart: () => void
}

type BlockCommand = {
  id: string
  title: string
  description: string
  keywords: string[]
  icon: React.ReactNode
  isActive?: (editor: Editor) => boolean
  run: (editor: Editor) => void
}

const TURN_INTO_ITEMS: BlockCommand[] = [
  {
    id: "text",
    title: "Text",
    description: "Plain paragraph text",
    keywords: ["text", "paragraph", "normal", "p"],
    icon: <TypeIcon className="size-3.5" />,
    isActive: (editor) =>
      editor.isActive("paragraph") &&
      !editor.isActive("bulletList") &&
      !editor.isActive("orderedList") &&
      !editor.isActive("taskList") &&
      !editor.isActive("blockquote"),
    run: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    id: "h1",
    title: "Heading 1",
    description: "Large section heading",
    keywords: ["h1", "heading", "title", "big"],
    icon: <Heading1Icon className="size-3.5" />,
    isActive: (editor) => editor.isActive("heading", { level: 1 }),
    run: (editor) => editor.chain().focus().setHeading({ level: 1 }).run(),
  },
  {
    id: "h2",
    title: "Heading 2",
    description: "Medium section heading",
    keywords: ["h2", "heading", "section"],
    icon: <Heading2Icon className="size-3.5" />,
    isActive: (editor) => editor.isActive("heading", { level: 2 }),
    run: (editor) => editor.chain().focus().setHeading({ level: 2 }).run(),
  },
  {
    id: "h3",
    title: "Heading 3",
    description: "Small subsection heading",
    keywords: ["h3", "heading", "sub"],
    icon: <Heading3Icon className="size-3.5" />,
    isActive: (editor) => editor.isActive("heading", { level: 3 }),
    run: (editor) => editor.chain().focus().setHeading({ level: 3 }).run(),
  },
  {
    id: "bullet",
    title: "Bulleted list",
    description: "Create a simple bulleted list",
    keywords: ["bullet", "list", "ul", "unordered"],
    icon: <ListIcon className="size-3.5" />,
    isActive: (editor) => editor.isActive("bulletList"),
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: "ordered",
    title: "Numbered list",
    description: "Create a numbered sequence",
    keywords: ["number", "ordered", "ol", "list"],
    icon: <ListOrderedIcon className="size-3.5" />,
    isActive: (editor) => editor.isActive("orderedList"),
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: "todo",
    title: "To-do list",
    description: "Track tasks with checkboxes",
    keywords: ["todo", "task", "check", "checkbox"],
    icon: <ListTodoIcon className="size-3.5" />,
    isActive: (editor) => editor.isActive("taskList"),
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
  },
  {
    id: "code",
    title: "Code",
    description: "Write formatted source code",
    keywords: ["code", "fence", "snippet", "pre"],
    icon: <SquareCodeIcon className="size-3.5" />,
    isActive: (editor) => editor.isActive("codeBlock"),
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: "quote",
    title: "Quote",
    description: "Highlight a quote or callout",
    keywords: ["quote", "blockquote", "callout"],
    icon: <QuoteIcon className="size-3.5" />,
    isActive: (editor) => editor.isActive("blockquote"),
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
]

const SLASH_COMMANDS: BlockCommand[] = [
  ...TURN_INTO_ITEMS.filter((item) => item.id !== "text"),
  {
    id: "table",
    title: "Table",
    description: "Insert a structured 3×3 table",
    keywords: ["table", "grid", "columns"],
    icon: <Table2Icon className="size-3.5" />,
    run: (editor) =>
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: "divider",
    title: "Divider",
    description: "Visually separate sections",
    keywords: ["divider", "hr", "line", "rule"],
    icon: <MinusIcon className="size-3.5" />,
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
]

type SlashState = {
  query: string
  from: number
  to: number
  left: number
  top: number
}

type BubbleState = {
  left: number
  top: number
}

type HoveredBlock = {
  pos: number
  nodeSize: number
  top: number
  height: number
  label: string
  words: number
  chars: number
}

type MeasuredTopBlock = HoveredBlock & {
  endPos: number
  index: number
  bottom: number
  rectTop: number
  rectBottom: number
}

type DragState = {
  sourcePos: number
  sourceEndPos: number
  sourceTop: number
  sourceHeight: number
  targetPos: number
  indicatorTop: number
  isNoOp: boolean
}

function collectTopLevelBlocks(editor: Editor, containerRect: DOMRect): MeasuredTopBlock[] {
  const blocks: MeasuredTopBlock[] = []
  const domChildren = Array.from(editor.view.dom.children)
  let index = 0
  editor.state.doc.forEach((node, offset) => {
    const rawDom = editor.view.nodeDOM(offset)
    const el =
      rawDom instanceof HTMLElement
        ? rawDom
        : (domChildren[index] as HTMLElement | undefined)
    if (el) {
      const rect = el.getBoundingClientRect()
      const text = node.textContent.trim()
      blocks.push({
        pos: offset,
        endPos: offset + node.nodeSize,
        nodeSize: node.nodeSize,
        index,
        top: rect.top - containerRect.top,
        bottom: rect.bottom - containerRect.top,
        height: rect.height,
        rectTop: rect.top,
        rectBottom: rect.bottom,
        label: blockTypeLabel(node.type.name, node.attrs),
        words: text ? text.split(/\s+/).length : 0,
        chars: node.textContent.length,
      })
    }
    index += 1
  })
  return blocks
}

function blockTypeLabel(name: string, attrs?: Record<string, unknown>): string {
  if (name === "heading") {
    const level = typeof attrs?.level === "number" ? attrs.level : 2
    return `Heading ${level}`
  }
  if (name === "bulletList") return "Bulleted list"
  if (name === "orderedList") return "Numbered list"
  if (name === "taskList") return "To-do list"
  if (name === "blockquote") return "Quote"
  if (name === "codeBlock") return "Code"
  if (name === "table") return "Table"
  if (name === "horizontalRule") return "Divider"
  return "Text"
}

function activeBlockLabel(state: {
  h1?: boolean
  h2?: boolean
  h3?: boolean
  bulletList?: boolean
  orderedList?: boolean
  taskList?: boolean
  blockquote?: boolean
  codeBlock?: boolean
} | null): string {
  if (state?.h1) return "Heading 1"
  if (state?.h2) return "Heading 2"
  if (state?.h3) return "Heading 3"
  if (state?.bulletList) return "Bulleted list"
  if (state?.orderedList) return "Numbered list"
  if (state?.taskList) return "To-do list"
  if (state?.blockquote) return "Quote"
  if (state?.codeBlock) return "Code"
  return "Normal Text"
}

function detectSlash(editor: Editor): SlashState | null {
  const { selection } = editor.state
  if (!selection.empty) return null
  if (editor.isActive("codeBlock")) return null
  const { $from } = selection
  const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, "\ufffc")
  const match = /(?:^|\s)\/([^\s/]*)$/.exec(textBefore)
  if (!match) return null
  const query = match[1] ?? ""
  const slashLength = query.length + 1
  const from = selection.from - slashLength
  const to = selection.from
  try {
    const coords = editor.view.coordsAtPos(selection.from)
    return {
      query,
      from,
      to,
      left: Math.min(coords.left, Math.max(16, window.innerWidth - 280)),
      top: Math.min(coords.bottom + 6, Math.max(16, window.innerHeight - 320)),
    }
  } catch {
    return null
  }
}

function detectBubble(editor: Editor): BubbleState | null {
  const { selection } = editor.state
  if (selection.empty) return null
  if (editor.isActive("codeBlock")) return null
  const text = editor.state.doc.textBetween(selection.from, selection.to).trim()
  if (!text) return null
  try {
    const start = editor.view.coordsAtPos(selection.from)
    const end = editor.view.coordsAtPos(selection.to)
    const left = Math.min(
      Math.max(start.left, 16),
      Math.max(16, window.innerWidth - 240)
    )
    const below = end.bottom + 8
    const top =
      below + 140 < window.innerHeight
        ? below
        : Math.max(56, Math.min(start.top, end.top) - 116)
    return { left, top }
  } catch {
    return null
  }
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
    onUpdate: ({ editor: instance }) => {
      onChange(instance.getMarkdown())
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
  const actionQuery = blockActionQuery.trim().toLowerCase()
  const showTurnIntoAction = !actionQuery || "turn into".includes(actionQuery)
  const showMoveUpAction = !actionQuery || "move up".includes(actionQuery)
  const showMoveDownAction = !actionQuery || "move down".includes(actionQuery)
  const showDuplicateAction = !actionQuery || "duplicate".includes(actionQuery)
  const showDeleteAction = !actionQuery || "delete".includes(actionQuery)
  const blockMoveTargets = blockMenu ? getAdjacentBlockTargets(blockMenu.block.pos) : null
  const matchingTurnInto = actionQuery
    ? TURN_INTO_ITEMS.filter(
        (item) =>
          item.title.toLowerCase().includes(actionQuery) ||
          item.keywords.some((kw) => kw.includes(actionQuery))
      )
    : []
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

      {/* Notion-style Floating Selection Menu with hover-activated 'Turn into' Flyout */}
      {bubble ? (
        <div
          role="toolbar"
          aria-label="Selection formatting"
          style={{ left: bubble.left, top: bubble.top }}
          onMouseDown={(event) => event.preventDefault()}
          className="fixed z-40 w-[204px] rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
        >
          {/* Turn into trigger (opens on hover, click, or ArrowRight) */}
          <div
            className="relative"
            onMouseEnter={openBubbleTurnInto}
            onMouseLeave={scheduleCloseBubbleTurnInto}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={turnIntoOpen}
              onClick={() => {
                clearTurnIntoCloseTimer()
                setTurnIntoOpen((value) => !value)
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight") {
                  event.preventDefault()
                  openBubbleTurnInto()
                } else if (event.key === "ArrowLeft" || event.key === "Escape") {
                  closeBubbleTurnIntoImmediately()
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
                          closeBubbleTurnIntoImmediately()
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

          {/* Inline formatting grid matching Notion's compact icon row */}
          <div className="grid grid-cols-6 gap-0.5" onMouseEnter={closeBubbleTurnIntoImmediately}>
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
              onClick={openLinkDialog}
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
      ) : null}

      {/* Notion-style Searchable Block Handle Menu */}
      {blockMenu ? (
        <div
          ref={blockMenuRef}
          role="menu"
          aria-label="Block actions menu"
          style={{ left: blockMenu.left, top: blockMenu.top }}
          className="fixed z-50 w-[236px] rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
        >
          <input
            type="text"
            value={blockActionQuery}
            onChange={(event) => setBlockActionQuery(event.target.value)}
            placeholder="Search actions…"
            aria-label="Search block actions"
            autoFocus
            className="h-7 w-full rounded-[6px] border border-primary/70 bg-background px-2 text-[13px] text-foreground outline-none ring-2 ring-primary/20 placeholder:text-muted-foreground"
          />

          <div className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-muted-foreground">
            {blockMenu.block.label}
          </div>

          <div className="space-y-0.5">
            {showTurnIntoAction ? (
              <div
                className="relative"
                onMouseEnter={openBlockTurnInto}
                onMouseLeave={scheduleCloseBlockTurnInto}
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={blockTurnIntoOpen}
                  onClick={() => {
                    clearBlockTurnIntoCloseTimer()
                    setBlockTurnIntoOpen((value) => !value)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault()
                      openBlockTurnInto()
                    } else if (event.key === "ArrowLeft") {
                      event.preventDefault()
                      closeBlockTurnIntoImmediately()
                    }
                  }}
                  className={cn(
                    "flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent",
                    blockTurnIntoOpen && "bg-accent"
                  )}
                >
                  <RefreshCwIcon className="size-3.5 text-muted-foreground" />
                  <span className="min-w-0 flex-1">Turn into</span>
                  <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                </button>
                {blockTurnIntoOpen ? (
                  <div
                    className={cn(
                      "absolute top-0 z-50",
                      blockMenuFlipLeft ? "right-full pr-1.5" : "left-full pl-1.5"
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
                            selectBlockText(blockMenu.block)
                            item.run(editor)
                            setBlockMenu(null)
                            closeBlockTurnIntoImmediately()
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
                onMouseEnter={closeBlockTurnIntoImmediately}
                onClick={() => {
                  selectBlockText(blockMenu.block)
                  item.run(editor)
                  setBlockMenu(null)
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
                disabled={blockMoveTargets?.prevPos === null}
                onMouseEnter={closeBlockTurnIntoImmediately}
                onClick={() => {
                  if (blockMoveTargets?.prevPos !== null && blockMoveTargets !== null) {
                    moveTopLevelBlock(blockMenu.block.pos, blockMoveTargets.prevPos)
                    setBlockMenu(null)
                    setHoveredBlock(null)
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
                disabled={blockMoveTargets?.nextEndPos === null}
                onMouseEnter={closeBlockTurnIntoImmediately}
                onClick={() => {
                  if (blockMoveTargets?.nextEndPos !== null && blockMoveTargets !== null) {
                    moveTopLevelBlock(blockMenu.block.pos, blockMoveTargets.nextEndPos)
                    setBlockMenu(null)
                    setHoveredBlock(null)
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
                onMouseEnter={closeBlockTurnIntoImmediately}
                onClick={() => duplicateBlock(blockMenu.block)}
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
                onMouseEnter={closeBlockTurnIntoImmediately}
                onClick={() => deleteBlock(blockMenu.block)}
                className="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[13px] text-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2Icon className="size-3.5 text-muted-foreground" />
                <span className="min-w-0 flex-1">Delete</span>
                <span className="text-[11px] text-muted-foreground">Del</span>
              </button>
            ) : null}
          </div>

          <div className="mt-1.5 border-t border-border/80 px-2 pb-0.5 pt-1.5 text-[11.5px] text-muted-foreground">
            {blockMenu.block.words} {blockMenu.block.words === 1 ? "word" : "words"},{" "}
            {blockMenu.block.chars} {blockMenu.block.chars === 1 ? "character" : "characters"}
          </div>
        </div>
      ) : null}

      {/* Notion-style Slash Command Menu */}
      {slash ? (
        <div
          role="listbox"
          aria-label="Slash commands"
          style={{ left: slash.left, top: slash.top }}
          onMouseDown={(event) => event.preventDefault()}
          className="nocs-scroll fixed z-50 max-h-72 w-[256px] overscroll-contain overflow-y-auto rounded-[10px] border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_8px_28px_rgba(15,15,15,0.12)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.48)]"
        >
          <p className="px-2 py-1 text-[11.5px] font-medium text-muted-foreground">
            Basic blocks
          </p>
          {filteredCommands.length === 0 ? (
            <p className="px-2 py-3 text-xs text-muted-foreground">No matching blocks</p>
          ) : (
            filteredCommands.map((cmd, index) => {
              const active = index === Math.min(slashIndex, filteredCommands.length - 1)
              return (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onPointerMove={() => setSlashIndex(index)}
                  onClick={() => executeSlash(cmd)}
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
      ) : null}

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="bg-panel sm:max-w-sm">
          <form onSubmit={applyLink} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Edit link</DialogTitle>
              <DialogDescription>
                Enter a URL to link the selected text, or leave empty to remove the link.
              </DialogDescription>
            </DialogHeader>
            <Field name="link-url">
              <FieldLabel>URL</FieldLabel>
              <Input
                type="url"
                value={linkUrl}
                onValueChange={setLinkUrl}
                placeholder="https://example.com"
                autoFocus
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Apply</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
})
