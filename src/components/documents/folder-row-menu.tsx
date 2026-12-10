"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  BotIcon,
  ChevronRightIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderIcon,
  HistoryIcon,
  LockIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PinIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { togglePinAction } from "@/app/actions/workspace-ux"
import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { ItemIconBadge } from "@/components/shared/item-icon-badge"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import type { ItemPresentation } from "@/lib/presentation"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { formatRelativeTime } from "@/lib/display"
import { cn } from "cn"

export type FolderRowAuthor = {
  revision?: string
  name: string
  actorType: string | null
  source: string | null
}

export function FolderRowItem({
  itemId,
  title,
  href,
  kind,
  updatedAt,
  canEdit,
  editHref,
  historyHref,
  accessHref,
  downloadHref,
  author,
  presentation,
  locationLabel,
  locationHref,
  showLocationColumn = false,
  depth = 0,
  expandable = false,
  expanded = false,
  onToggleExpand,
  childCount,
}: {
  itemId?: string
  title: string
  href: string
  kind: "folder" | "document"
  updatedAt: string
  canEdit: boolean
  editHref?: string
  historyHref?: string
  accessHref?: string
  downloadHref?: string
  author?: FolderRowAuthor
  presentation?: ItemPresentation | null
  locationLabel?: string
  locationHref?: string
  showLocationColumn?: boolean
  depth?: number
  expandable?: boolean
  expanded?: boolean
  onToggleExpand?: () => void
  childCount?: number
}) {
  const router = useRouter()
  const [contextPos, setContextPos] = React.useState<{ x: number; y: number } | null>(null)
  const menuRef = React.useRef<HTMLDivElement>(null)
  const returnFocusRef = React.useRef<HTMLElement | null>(null)

  const closeContextMenu = React.useCallback((restoreFocus = false) => {
    setContextPos(null)
    const prev = returnFocusRef.current
    returnFocusRef.current = null
    if (restoreFocus && prev && document.contains(prev)) {
      requestAnimationFrame(() => prev.focus())
    }
  }, [])

  React.useEffect(() => {
    if (!contextPos) return
    requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    })
    function close(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") {
          event.preventDefault()
          closeContextMenu(true)
        }
        return
      }
      if (
        event instanceof MouseEvent &&
        menuRef.current &&
        menuRef.current.contains(event.target as Node)
      ) {
        return
      }
      closeContextMenu(false)
    }
    const onScroll = () => closeContextMenu(false)
    window.addEventListener("mousedown", close)
    window.addEventListener("keydown", close)
    window.addEventListener("scroll", onScroll, { capture: true, once: true })
    return () => {
      window.removeEventListener("mousedown", close)
      window.removeEventListener("keydown", close)
      window.removeEventListener("scroll", onScroll, { capture: true })
    }
  }, [contextPos, closeContextMenu])

  function handleContextMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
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

  const isAgent = author?.actorType === "agent"
  const relativeTime = formatRelativeTime(updatedAt)

  return (
    <div
      onContextMenu={(event) => {
        event.preventDefault()
        if (document.activeElement instanceof HTMLElement) {
          returnFocusRef.current = document.activeElement
        }
        setContextPos({ x: event.clientX, y: event.clientY })
      }}
      className="group relative flex min-h-[42px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/65 px-2 py-1.5 transition-colors hover:bg-accent/60 sm:flex-nowrap"
    >
      {/* Page / folder name column with optional inline expand chevron */}
      <div
        className="flex min-w-0 flex-1 items-center gap-1"
        style={depth > 0 ? { paddingLeft: `${depth * 20}px` } : undefined}
      >
        {expandable ? (
          <button
            type="button"
            aria-label={expanded ? `Collapse ${title}` : `Expand ${title}`}
            aria-expanded={expanded}
            onClick={(event) => {
              event.stopPropagation()
              onToggleExpand?.()
            }}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground/80 transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ChevronRightIcon
              aria-hidden="true"
              className={cn(
                "size-3.5 transition-transform duration-150",
                expanded && "rotate-90"
              )}
            />
          </button>
        ) : depth > 0 ? (
          <span className="inline-flex size-5 shrink-0" aria-hidden="true" />
        ) : null}

        <Link
          href={href}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[5px] py-0.5 text-[14px] font-medium text-foreground outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex size-5 shrink-0 items-center justify-center">
            <ItemIconBadge presentation={presentation} kind={kind} size="sm" />
          </span>
          <span className="min-w-0 truncate text-left">
            <bdi>{title}</bdi>
          </span>
          {kind === "folder" && typeof childCount === "number" ? (
            <span className="shrink-0 text-[12px] font-normal tabular-nums text-muted-foreground/75">
              {childCount}
            </span>
          ) : null}
          {kind === "document" && !canEdit ? (
            <span
              className={cn(
                "inline-flex h-5 shrink-0 items-center gap-1 rounded bg-secondary px-1.5 text-[11px] font-normal text-muted-foreground",
                !showLocationColumn && "lg:hidden"
              )}
            >
              <LockIcon aria-hidden="true" className="size-2.5" />
              Read only
            </span>
          ) : null}
        </Link>
      </div>

      {/* Updated by column (matches Notion Library avatar + name column) */}
      <div className="hidden w-[216px] shrink-0 items-center gap-2 md:flex">
        {author?.name ? (
          <>
            <IdentityAvatar
              name={author.name}
              kind={isAgent ? "agent" : author.actorType === "system" ? "system" : "person"}
              size="xs"
            />
            <span className="min-w-0 truncate text-[13px] text-foreground/85">
              {author.name}
            </span>
            {isAgent ? (
              <span className="inline-flex h-4.5 shrink-0 items-center gap-0.5 rounded bg-accent-subtle px-1.5 text-[10.5px] font-medium text-accent-subtle-foreground">
                <BotIcon aria-hidden="true" className="size-2.5" />
                AI
              </span>
            ) : null}
            {author.source === "mcp" ? (
              <span className="shrink-0 text-[11px] text-muted-foreground">MCP</span>
            ) : null}
          </>
        ) : (
          <span className="text-[13px] text-muted-foreground/55">—</span>
        )}
      </div>

      {/* Location (Workspace Home) OR Type/Access (Folder View) column */}
      <div className="hidden w-[136px] shrink-0 items-center lg:flex">
        {showLocationColumn ? (
          locationLabel ? (
            locationHref ? (
              <Link
                href={locationHref}
                className="inline-flex min-h-6 max-w-full items-center gap-1.5 truncate rounded-[5px] px-1.5 py-0.5 text-[12.5px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <FolderIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />
                <span className="truncate">{locationLabel}</span>
              </Link>
            ) : (
              <span className="inline-flex max-w-full items-center gap-1.5 truncate px-1.5 py-0.5 text-[12.5px] text-muted-foreground">
                <FolderIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />
                <span className="truncate">{locationLabel}</span>
              </span>
            )
          ) : (
            <span className="text-[12.5px] text-muted-foreground/55">—</span>
          )
        ) : kind === "folder" ? (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <FolderIcon aria-hidden="true" className="size-3.5 text-muted-foreground/75" />
            Folder
          </span>
        ) : !canEdit ? (
          <span className="inline-flex h-5 items-center gap-1 rounded bg-secondary px-1.5 text-[11.5px] font-normal text-muted-foreground">
            <LockIcon aria-hidden="true" className="size-3" />
            Read only
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <FileTextIcon aria-hidden="true" className="size-3.5 text-muted-foreground/75" />
            Document
          </span>
        )}
      </div>

      {/* Last edited column */}
      <div className="hidden w-[112px] shrink-0 justify-end text-[13px] tabular-nums text-muted-foreground sm:flex">
        {relativeTime}
      </div>

      {/* Compact mobile metadata line */}
      <div className="order-last min-w-0 basis-full pl-[30px] text-[12px] text-muted-foreground sm:hidden">
        {showLocationColumn && locationLabel ? <span>{locationLabel} · </span> : null}
        {author?.name ? (
          <span>
            {isAgent ? "AI agent · " : ""}
            {author.name}
            {author.source === "mcp" ? " · via MCP" : ""} ·{" "}
          </span>
        ) : null}
        {relativeTime}
      </div>

      {/* Quick actions + overflow menu */}
      <span className="flex shrink-0 items-center justify-end gap-0.5 sm:w-[82px]">
        {editHref ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Edit ${title}`}
            title="Edit"
            render={<Link href={editHref} />}
            className="hidden size-7 rounded-[5px] text-muted-foreground opacity-0 transition-opacity hover:bg-secondary hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 sm:inline-flex"
          >
            <PencilIcon className="size-3.5" />
          </Button>
        ) : null}
        {historyHref ? (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`History for ${title}`}
            title="History"
            render={<Link href={historyHref} />}
            className="hidden size-7 rounded-[5px] text-muted-foreground opacity-0 transition-opacity hover:bg-secondary hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 sm:inline-flex"
          >
            <HistoryIcon className="size-3.5" />
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Actions for ${title}`}
                className="size-7 rounded-[5px] text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=open]:bg-secondary data-[state=open]:text-foreground"
              />
            }
          >
            <MoreHorizontalIcon className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{kind === "folder" ? "Folder" : "Document"}</DropdownMenuLabel>
              <DropdownMenuItem render={<Link href={href} />}>
                <ExternalLinkIcon /> Open
              </DropdownMenuItem>
              {itemId ? (
                <DropdownMenuItem
                  onClick={async () => {
                    const result = await togglePinAction({ itemId, pinned: true })
                    if (!result.ok) {
                      toast.error(result.error.message)
                      return
                    }
                    toast.success("Pinned to sidebar")
                    router.refresh()
                  }}
                >
                  <PinIcon /> Pin to sidebar
                </DropdownMenuItem>
              ) : null}
              {editHref ? (
                <DropdownMenuItem render={<Link href={editHref} />}>
                  <PencilIcon /> Edit
                </DropdownMenuItem>
              ) : null}
              {historyHref ? (
                <DropdownMenuItem render={<Link href={historyHref} />}>
                  <HistoryIcon /> History
                </DropdownMenuItem>
              ) : null}
              {accessHref ? (
                <DropdownMenuItem render={<Link href={accessHref} />}>
                  <ShieldCheckIcon /> Access
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuGroup>
            {downloadHref ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<a href={downloadHref} download />}>
                  <DownloadIcon /> Download Markdown
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>

      {contextPos ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`Context actions for ${title}`}
          onKeyDown={handleContextMenuKeyDown}
          style={{
            position: "fixed",
            left: Math.min(
              contextPos.x,
              typeof window !== "undefined" ? window.innerWidth - 208 : contextPos.x
            ),
            top: Math.min(
              contextPos.y,
              typeof window !== "undefined" ? window.innerHeight - 220 : contextPos.y
            ),
          }}
          className="z-50 w-48 overscroll-contain rounded-[8px] border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgba(15,15,15,0.1)]"
        >
          <div className="px-2 py-1 text-xs font-medium text-muted-foreground">
            {kind === "folder" ? "Folder" : "Document"}
          </div>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              setContextPos(null)
              router.push(href)
            }}
          >
            <ExternalLinkIcon className="size-3.5 text-muted-foreground" /> Open
          </button>
          {itemId ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={async () => {
                setContextPos(null)
                const result = await togglePinAction({ itemId, pinned: true })
                if (!result.ok) {
                  toast.error(result.error.message)
                  return
                }
                toast.success("Pinned to sidebar")
                router.refresh()
              }}
            >
              <PinIcon className="size-3.5 text-muted-foreground" /> Pin to sidebar
            </button>
          ) : null}
          {editHref ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                setContextPos(null)
                router.push(editHref)
              }}
            >
              <PencilIcon className="size-3.5 text-muted-foreground" /> Edit
            </button>
          ) : null}
          {historyHref ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                setContextPos(null)
                router.push(historyHref)
              }}
            >
              <HistoryIcon className="size-3.5 text-muted-foreground" /> History
            </button>
          ) : null}
          {accessHref ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                setContextPos(null)
                router.push(accessHref)
              }}
            >
              <ShieldCheckIcon className="size-3.5 text-muted-foreground" /> Access
            </button>
          ) : null}
          {downloadHref ? (
            <>
              <div className="my-1 h-px bg-border" />
              <a
                href={downloadHref}
                download
                role="menuitem"
                onClick={() => setContextPos(null)}
                className="flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              >
                <DownloadIcon className="size-3.5 text-muted-foreground" /> Download Markdown
              </a>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
