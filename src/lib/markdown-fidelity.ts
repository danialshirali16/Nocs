import { MarkdownManager } from "@tiptap/markdown"
import remarkGfm from "remark-gfm"
import remarkParse from "remark-parse"
import { unified } from "unified"

import { editorExtensions } from "@/lib/editor-extensions"

type MdNode = {
  type?: string
  value?: unknown
  children?: MdNode[]
  spread?: unknown
  position?: unknown
  data?: unknown
  align?: unknown
  [key: string]: unknown
}

function canonical(node: MdNode): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "position" || key === "spread" || key === "data") continue
    if (key === "children" && Array.isArray(value)) {
      result[key] = (value as MdNode[]).map(canonical)
      continue
    }
    result[key] = value
  }
  return result
}

function mdast(markdown: string): MdNode {
  return unified().use(remarkParse).use(remarkGfm).parse(markdown) as MdNode
}

function collectFeatureReasons(node: MdNode, reasons: Set<string>): void {
  if (!node) return
  if (node.type === "html") reasons.add("inline or block HTML")
  if (node.type === "footnoteDefinition" || node.type === "footnoteReference") {
    reasons.add("footnotes")
  }
  if (node.type === "definition" || node.type === "linkReference" || node.type === "imageReference") {
    reasons.add("reference-style links")
  }
  if (node.type === "table" && Array.isArray(node.align) && node.align.some(Boolean)) {
    reasons.add("custom table column alignment")
  }
  if (node.type === "yaml" || node.type === "toml") {
    reasons.add("frontmatter")
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) collectFeatureReasons(child, reasons)
  }
}

export function checkMarkdownFidelity(markdown: string): {
  ok: boolean
  serialized?: string
  reason?: string
} {
  try {
    const manager = new MarkdownManager({ extensions: editorExtensions() })
    const document = manager.parse(markdown)
    const serialized = manager.serialize(document)
    const beforeTree = mdast(markdown)
    const afterTree = mdast(serialized)
    const before = JSON.stringify(canonical(beforeTree))
    const after = JSON.stringify(canonical(afterTree))
    const hasYamlFrontmatter = /^---\s*\n[\s\S]*?\n---\s*(\n|$)/.test(markdown.trimStart())
    if (before !== after || hasYamlFrontmatter) {
      const reasons = new Set<string>()
      collectFeatureReasons(beforeTree, reasons)
      if (hasYamlFrontmatter) {
        reasons.add("YAML frontmatter")
      }
      const list = Array.from(reasons)
      const detail =
        list.length > 0
          ? `Markdown mode is required to preserve ${list.join(", ")}.`
          : "Markdown mode is required because this document uses syntax the visual editor cannot preserve verbatim."
      return {
        ok: false,
        serialized,
        reason: detail,
      }
    }
    return { ok: true, serialized }
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "Markdown could not be parsed for visual editing.",
    }
  }
}
