"use client"

import type * as React from "react"
import {
  DownloadIcon,
  ExternalLinkIcon,
  HistoryIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  ShieldCheckIcon,
} from "lucide-react"

import type { NocsTreeItem } from "@/components/shell/sidebar-storage"

export function SidebarContextMenu({
  menuRef,
  item,
  x,
  y,
  activeSlug,
  isPinned,
  onClose,
  onTogglePin,
  onNavigate,
}: {
  menuRef: React.RefObject<HTMLDivElement | null>
  item: NocsTreeItem
  x: number
  y: number
  activeSlug: string
  isPinned: boolean
  onClose: () => void
  onTogglePin: (itemId: string, nextPinned: boolean) => void
  onNavigate: (href: string) => void
}) {
  function handleMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
    )
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === "ArrowDown") {
      event.preventDefault()
      items[(current + 1) % items.length]?.focus()
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      items[(current - 1 + items.length) % items.length]?.focus()
    } else if (event.key === "Home") {
      event.preventDefault()
      items[0]?.focus()
    } else if (event.key === "End") {
      event.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${item.label}`}
      onKeyDown={handleMenuKeyDown}
      style={{
        position: "fixed",
        left: Math.min(x, typeof window !== "undefined" ? window.innerWidth - 208 : x),
        top: Math.min(y, typeof window !== "undefined" ? window.innerHeight - 260 : y),
      }}
      className="z-50 w-48 overscroll-contain rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg"
    >
      <div className="truncate px-2 py-1 text-xs font-medium text-muted-foreground">
        {item.kind === "folder" ? "Folder" : "Document"}
      </div>
      <button
        type="button"
        role="menuitem"
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
        onClick={() => {
          onClose()
          if (item.href) onNavigate(item.href)
        }}
      >
        <ExternalLinkIcon className="size-4" /> Open
      </button>
      <button
        type="button"
        role="menuitem"
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
        onClick={() => {
          onClose()
          onTogglePin(item.value, !isPinned)
        }}
      >
        {isPinned ? (
          <>
            <PinOffIcon className="size-4" /> Unpin
          </>
        ) : (
          <>
            <PinIcon className="size-4" /> Pin to sidebar
          </>
        )}
      </button>
      {item.kind === "document" && item.canEdit ? (
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
          onClick={() => {
            onClose()
            onNavigate(`/w/${activeSlug}/d/${item.value}/edit?mode=visual`)
          }}
        >
          <PencilIcon className="size-4" /> Edit
        </button>
      ) : null}
      {item.kind === "document" ? (
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
          onClick={() => {
            onClose()
            onNavigate(`/w/${activeSlug}/d/${item.value}/history`)
          }}
        >
          <HistoryIcon className="size-4" /> History
        </button>
      ) : null}
      {item.canManage ? (
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
          onClick={() => {
            const segment = item.kind === "folder" ? "f" : "d"
            onClose()
            onNavigate(`/w/${activeSlug}/${segment}/${item.value}/access`)
          }}
        >
          <ShieldCheckIcon className="size-4" /> Access
        </button>
      ) : null}
      {item.kind === "document" ? (
        <>
          <div className="my-1 h-px bg-border" />
          <a
            href={`/api/documents/${item.value}/raw`}
            download
            role="menuitem"
            onClick={onClose}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
          >
            <DownloadIcon className="size-4" /> Download Markdown
          </a>
        </>
      ) : null}
    </div>
  )
}
