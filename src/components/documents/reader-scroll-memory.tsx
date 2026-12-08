"use client"

import * as React from "react"

type StoredPosition = {
  top?: number
  anchorId?: string
  offset?: number
}

function parseStored(value: string | null): StoredPosition | null {
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as unknown
    if (parsed && typeof parsed === "object") return parsed as StoredPosition
  } catch {
    const number = Number(value)
    if (Number.isFinite(number)) return { top: number }
  }
  return null
}

export function ReaderScrollMemory({
  documentId,
  className,
  children,
}: {
  documentId: string
  className?: string
  children: React.ReactNode
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const restoring = React.useRef(false)
  const key = `folio:reader-scroll:${documentId}`

  React.useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    restoring.current = true
    let stored: StoredPosition | null = null
    try {
      stored = parseStored(sessionStorage.getItem(key))
    } catch {
      stored = null
    }

    const frame = requestAnimationFrame(() => {
      let top = stored?.top ?? 0
      if (stored?.anchorId) {
        const heading = node.querySelector<HTMLElement>(`#${CSS.escape(stored.anchorId)}`)
        if (heading) {
          const relative =
            heading.getBoundingClientRect().top -
            node.getBoundingClientRect().top +
            node.scrollTop
          top = Math.max(0, relative + (stored.offset ?? 0))
        }
      }
      node.scrollTop = top
      restoring.current = false
    })
    return () => {
      cancelAnimationFrame(frame)
      restoring.current = false
    }
  }, [key])

  return (
    <div
      ref={ref}
      className={className}
      onScroll={(event) => {
        if (restoring.current) return
        const node = event.currentTarget
        const headings = node.querySelectorAll<HTMLElement>(
          ".reading :is(h1,h2,h3,h4,h5,h6)[id]"
        )
        let anchor: HTMLElement | null = null
        for (const heading of headings) {
          if (heading.getBoundingClientRect().top - node.getBoundingClientRect().top <= 8) {
            anchor = heading
          } else {
            break
          }
        }
        try {
          sessionStorage.setItem(
            key,
            JSON.stringify({
              top: node.scrollTop,
              anchorId: anchor?.id,
              offset: anchor
                ? node.scrollTop -
                  (anchor.getBoundingClientRect().top -
                    node.getBoundingClientRect().top +
                    node.scrollTop)
                : undefined,
            })
          )
        } catch {
          // Ignore storage failures.
        }
      }}
    >
      {children}
    </div>
  )
}
