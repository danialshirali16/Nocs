import * as React from "react"
import type { Editor } from "@tiptap/react"
import {
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  MinusIcon,
  QuoteIcon,
  SquareCodeIcon,
  Table2Icon,
  TypeIcon,
} from "lucide-react"

export type BlockCommand = {
  id: string
  title: string
  description: string
  keywords: string[]
  icon: React.ReactNode
  isActive?: (editor: Editor) => boolean
  run: (editor: Editor) => void
}

export type SlashState = {
  query: string
  from: number
  to: number
  left: number
  top: number
}

export type BubbleState = {
  left: number
  top: number
}

export type HoveredBlock = {
  pos: number
  nodeSize: number
  top: number
  height: number
  label: string
  words: number
  chars: number
}

export type MeasuredTopBlock = HoveredBlock & {
  endPos: number
  index: number
  bottom: number
  rectTop: number
  rectBottom: number
}

export type DragState = {
  sourcePos: number
  sourceEndPos: number
  sourceTop: number
  sourceHeight: number
  targetPos: number
  indicatorTop: number
  isNoOp: boolean
}

export type EditorMarkState = {
  bold?: boolean
  italic?: boolean
  strike?: boolean
  code?: boolean
  link?: boolean
  h1?: boolean
  h2?: boolean
  h3?: boolean
  bulletList?: boolean
  orderedList?: boolean
  taskList?: boolean
  blockquote?: boolean
  codeBlock?: boolean
} | null

export const TURN_INTO_ITEMS: BlockCommand[] = [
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

export const SLASH_COMMANDS: BlockCommand[] = [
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

export function blockTypeLabel(name: string, attrs?: Record<string, unknown>): string {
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

export function collectTopLevelBlocks(editor: Editor, containerRect: DOMRect): MeasuredTopBlock[] {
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

export function activeBlockLabel(state: EditorMarkState): string {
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

export function detectSlash(editor: Editor): SlashState | null {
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

export function detectBubble(editor: Editor): BubbleState | null {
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
