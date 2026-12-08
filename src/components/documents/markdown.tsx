import * as React from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import remarkGfm from "remark-gfm"

import { CodeBlockPre } from "@/components/documents/code-block"
import { slugifyHeading, textLanguage } from "@/lib/display"

const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ["className", /^language-./]],
    span: [...(defaultSchema.attributes?.span ?? []), ["className", /^hljs/]],
    th: [...(defaultSchema.attributes?.th ?? []), "align"],
    td: [...(defaultSchema.attributes?.td ?? []), "align"],
  },
}

function textFromChildren(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(textFromChildren).join("")
  if (React.isValidElement(node)) {
    return textFromChildren((node.props as { children?: React.ReactNode }).children)
  }
  return ""
}

export function Markdown({
  content,
  withHeadingIds = false,
  compact = false,
}: {
  content: string
  withHeadingIds?: boolean
  compact?: boolean
}) {
  const counts = new Map<string, number>()
  const nextId = (children: React.ReactNode) => {
    if (!withHeadingIds) return undefined
    const base = slugifyHeading(textFromChildren(children))
    const seen = counts.get(base) ?? 0
    counts.set(base, seen + 1)
    return seen === 0 ? base : `${base}-${seen + 1}`
  }

  return (
    <div className={compact ? "reading reading-compact" : "reading"} dir="auto">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, schema], [rehypeHighlight, { ignoreMissing: true }]]}
        skipHtml
        components={{
          h1: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <h1 lang={textLanguage(textFromChildren(children))} {...rest}>
                {children}
              </h1>
            )
          },
          h2: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <h2
                id={nextId(children)}
                lang={textLanguage(textFromChildren(children))}
                {...rest}
              >
                {children}
              </h2>
            )
          },
          h3: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <h3
                id={nextId(children)}
                lang={textLanguage(textFromChildren(children))}
                {...rest}
              >
                {children}
              </h3>
            )
          },
          p: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <p lang={textLanguage(textFromChildren(children))} {...rest}>
                {children}
              </p>
            )
          },
          li: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <li lang={textLanguage(textFromChildren(children))} {...rest}>
                {children}
              </li>
            )
          },
          blockquote: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <blockquote dir="auto" lang={textLanguage(textFromChildren(children))} {...rest}>
                {children}
              </blockquote>
            )
          },
          pre: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return <CodeBlockPre {...rest}>{children}</CodeBlockPre>
          },
          table: ({ children, ...props }) => {
            const { node: _unused, ...rest } = props as Record<string, unknown>
            void _unused
            return (
              <div className="table-scroll">
                <table {...rest}>{children}</table>
              </div>
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
