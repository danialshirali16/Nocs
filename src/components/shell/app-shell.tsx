"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  CheckIcon,
  ChevronRightIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderIcon,
  HistoryIcon,
  HomeIcon,
  LogOutIcon,
  MoonIcon,
  PanelLeftIcon,
  PencilIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShieldIcon,
  SunIcon,
} from "lucide-react"

import { AgentBridge } from "@/components/agent/agent-bridge"
import { NocsMark } from "@/components/shared/nocs-mark"
import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { PlatformKbd } from "@/components/shared/platform-kbd"
import { SearchDialog } from "@/components/shell/search-dialog"
import { ShellActionsProvider } from "@/components/shell/shell-context"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useNocsTheme, type ThemeChoice } from "@/components/use-theme"
import { resolveDocumentTitle } from "@/lib/display"
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  type TreeItemData,
} from "@ui-sdk/react/tree"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

export type ShellUser = {
  id: string
  name: string
  email: string
  isAdmin: boolean
  isAgent: boolean
}

export type ShellWorkspace = { slug: string; name: string }

export type ShellTreeNode = {
  id: string
  kind: "folder" | "document"
  name: string
  title?: string
  path: string
  canEdit?: boolean
  canManage?: boolean
  children?: ShellTreeNode[]
}

type NocsTreeItem = TreeItemData & {
  kind: "folder" | "document"
  canEdit?: boolean
  canManage?: boolean
}

const SIDEBAR_STORAGE_KEY = "nocs:sidebar"
const sidebarListeners = new Set<() => void>()

function subscribeSidebar(callback: () => void): () => void {
  sidebarListeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key === SIDEBAR_STORAGE_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    sidebarListeners.delete(callback)
    window.removeEventListener("storage", onStorage)
  }
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "collapsed"
  } catch {
    return false
  }
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false
}

function setSidebarCollapsedStored(next: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "collapsed" : "expanded")
  } catch {
    // Private browsing can disable localStorage.
  }
  for (const listener of sidebarListeners) listener()
}

function expandedStorageKey(slug: string): string {
  return `nocs:tree-expanded:${slug}`
}

const treeListeners = new Set<() => void>()

function subscribeTreeExpansion(callback: () => void): () => void {
  treeListeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith("nocs:tree-expanded:")) callback()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    treeListeners.delete(callback)
    window.removeEventListener("storage", onStorage)
  }
}

function readStoredExpandedRaw(slug: string): string | null {
  try {
    return window.localStorage.getItem(expandedStorageKey(slug))
  } catch {
    return null
  }
}

function writeStoredExpanded(slug: string, ids: string[]): void {
  try {
    window.localStorage.setItem(expandedStorageKey(slug), JSON.stringify(ids))
  } catch {
    // Ignore storage failures.
  }
  for (const listener of treeListeners) listener()
}

function itemHref(slug: string, node: ShellTreeNode): string {
  return node.kind === "folder" ? `/w/${slug}/f/${node.id}` : `/w/${slug}/d/${node.id}`
}

function toTreeItems(slug: string, nodes: ShellTreeNode[]): NocsTreeItem[] {
  return nodes.map((node) => ({
    value: node.id,
    label:
      node.kind === "document"
        ? resolveDocumentTitle(node.title, node.name)
        : node.name,
    href: itemHref(slug, node),
    kind: node.kind,
    canEdit: node.canEdit,
    canManage: node.canManage,
    children: node.children ? toTreeItems(slug, node.children) : undefined,
  }))
}

function collectFolders(nodes: ShellTreeNode[]): string[] {
  const result: string[] = []
  for (const node of nodes) {
    if (node.kind === "folder") result.push(node.id)
    if (node.children) result.push(...collectFolders(node.children))
  }
  return result
}

function ancestorFolderIds(nodes: ShellTreeNode[], targetId: string): string[] {
  for (const node of nodes) {
    if (node.id === targetId) return []
    if (node.children) {
      const path = ancestorFolderIds(node.children, targetId)
      if (path.length > 0 || node.children.some((child) => child.id === targetId)) {
        return [node.id, ...path]
      }
    }
  }
  return []
}

function hrefById(items: TreeItemData[], map: Map<string, string | undefined>): void {
  for (const item of items) {
    map.set(item.value, item.href)
    if (item.children) hrefById(item.children, map)
  }
}

function TreeRows({
  items,
  onContextItem,
}: {
  items: NocsTreeItem[]
  onContextItem: (item: NocsTreeItem, x: number, y: number) => void
}) {
  return (
    <>
      {items.map((item) => {
        const branch = Boolean(item.children && item.children.length > 0) || item.kind === "folder"
        const Icon = item.kind === "folder" ? FolderIcon : FileTextIcon
        return (
          <TreeItem key={item.value} value={item.value} branch={branch}>
            <TreeItemLabel
              render={
                <Link
                  href={item.href ?? "#"}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    onContextItem(item, event.clientX, event.clientY)
                  }}
                  onKeyDown={(event) => {
                    if ((event.shiftKey && event.key === "F10") || event.key === "ContextMenu") {
                      event.preventDefault()
                      const rect = event.currentTarget.getBoundingClientRect()
                      onContextItem(item, rect.left + 16, rect.bottom + 4)
                    }
                  }}
                />
              }
            >
              {branch ? (
                <TreeItemIndicator>
                  <ChevronRightIcon className="size-3" />
                </TreeItemIndicator>
              ) : (
                <span className="inline-flex size-3 shrink-0" aria-hidden="true" />
              )}
              <Icon
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0",
                  item.kind === "folder"
                    ? "text-muted-foreground/85"
                    : "text-muted-foreground/75"
                )}
              />
              <span className="min-w-0 flex-1 truncate text-left">
                <bdi>{item.label}</bdi>
              </span>
            </TreeItemLabel>
            {branch && item.children && item.children.length > 0 ? (
              <TreeGroup>
                <TreeRows
                  items={item.children as NocsTreeItem[]}
                  onContextItem={onContextItem}
                />
              </TreeGroup>
            ) : null}
          </TreeItem>
        )
      })}
    </>
  )
}

function ThemeMenu({ compact = false }: { compact?: boolean }) {
  const { theme, resolvedTheme, setTheme, mounted } = useNocsTheme()
  const dark = mounted && resolvedTheme === "dark"
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size={compact ? "icon" : "icon-xs"}
                  className={cn(
                    "rounded-[6px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                    compact ? "size-9" : "size-7"
                  )}
                  aria-label="Theme"
                >
                  {dark ? <MoonIcon className="size-4" /> : <SunIcon className="size-4" />}
                </Button>
              }
            />
          }
        />
        <TooltipContent side={compact ? "right" : "top"}>
          Theme: {theme === "system" ? `System (${resolvedTheme})` : theme}
        </TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="start" side="top" className="w-40">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as ThemeChoice)}
        >
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function AccountMenu({
  user,
  compact = false,
  className,
}: {
  user: ShellUser
  compact?: boolean
  className?: string
}) {
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
            <Button
              type="button"
              variant="ghost"
              size={compact ? "icon" : "sm"}
              aria-label={`Account menu for ${user.name}`}
              className={cn(
                "min-w-0 gap-2 rounded-[6px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                compact ? "size-9" : "h-7 flex-1 justify-start px-1.5",
                className
              )}
            >
              <IdentityAvatar
                name={user.name}
                kind={user.isAgent ? "agent" : "person"}
                size="xs"
              />
              {compact ? null : (
                <>
                  <span className="min-w-0 flex-1 truncate text-left text-[13px] font-medium text-foreground">
                    {user.name}
                  </span>
                  <ChevronRightIcon className="size-3 shrink-0 rotate-90 text-muted-foreground/70" />
                </>
              )}
            </Button>
        }
      />
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate py-1.5">
            {user.name}
            <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">
              {user.email}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            render={
              <Link href="/settings/tokens">
                <SettingsIcon /> Tokens and access
              </Link>
            }
          />
          {user.isAdmin ? (
            <DropdownMenuItem
              render={
                <Link href="/admin/workspaces">
                  <ShieldIcon /> Administration
                </Link>
              }
            />
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" })
            router.push("/login")
            router.refresh()
          }}
        >
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function WorkspaceSwitcher({
  workspaces,
  activeSlug,
  onNavigate,
}: {
  workspaces: ShellWorkspace[]
  activeSlug: string
  onNavigate?: () => void
}) {
  const active = workspaces.find((workspace) => workspace.slug === activeSlug)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Workspace"
            className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 text-left transition-colors hover:bg-sidebar-accent"
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-foreground text-[11px] font-semibold text-background">
              {active?.name.slice(0, 1).toUpperCase() ?? "F"}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
              {active?.name ?? "Workspace"}
            </span>
            <ChevronRightIcon className="size-3 shrink-0 rotate-90 text-muted-foreground" />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="w-[208px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((workspace) => (
            <DropdownMenuItem
              key={workspace.slug}
              render={<Link href={`/w/${workspace.slug}`} onClick={onNavigate} />}
            >
              <span className="flex size-5 items-center justify-center rounded-[5px] bg-accent text-[11px] font-semibold text-accent-foreground">
                {workspace.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
              {workspace.slug === activeSlug ? <CheckIcon className="size-4 text-primary" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CollapsedSidebar({
  user,
  onExpand,
  onSearch,
}: {
  user: ShellUser
  onExpand: () => void
  onSearch: () => void
}) {
  return (
    <div className="flex h-full flex-col items-center gap-2 py-3">
      <Link href="/" aria-label="Nocs home" className="mb-1">
        <NocsMark />
      </Link>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Expand sidebar"
              onClick={onExpand}
            >
              <PanelLeftIcon />
            </Button>
          }
        />
        <TooltipContent side="right">Expand sidebar</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Search documents"
              onClick={onSearch}
            >
              <SearchIcon />
            </Button>
          }
        />
        <TooltipContent side="right">
          Search (<PlatformKbd keyName="K" className="h-4 min-w-4 px-1 text-[10px]" />)
        </TooltipContent>
      </Tooltip>
      <div className="flex-1" />
      <ThemeMenu compact />
      <AccountMenu user={user} compact />
    </div>
  )
}

function SidebarContent({
  user,
  workspaces,
  activeSlug,
  root,
  currentId,
  pathname,
  onCollapse,
  onSearch,
  closeMobile,
}: {
  user: ShellUser
  workspaces: ShellWorkspace[]
  activeSlug: string
  root: ShellTreeNode
  currentId: string | null
  pathname: string
  onCollapse?: () => void
  onSearch: () => void
  closeMobile?: () => void
}) {
  const router = useRouter()
  const treeItems = React.useMemo(
    () => toTreeItems(activeSlug, root.children ?? []) as NocsTreeItem[],
    [activeSlug, root]
  )
  const allFolderIds = React.useMemo(() => collectFolders(root.children ?? []), [root])
  const folderIdSet = React.useMemo(() => new Set(allFolderIds), [allFolderIds])
  const currentAncestors = React.useMemo(
    () => (currentId ? ancestorFolderIds(root.children ?? [], currentId) : []),
    [root, currentId]
  )
  const storedRaw = React.useSyncExternalStore(
    subscribeTreeExpansion,
    () => readStoredExpandedRaw(activeSlug),
    () => null
  )
  const expandedIds = React.useMemo(() => {
    if (storedRaw === null) {
      const initial = new Set(currentAncestors)
      if (currentId && folderIdSet.has(currentId)) initial.add(currentId)
      return Array.from(initial)
    }
    try {
      const parsed = JSON.parse(storedRaw) as unknown
      if (!Array.isArray(parsed)) return allFolderIds
      const valid = parsed.filter(
        (id): id is string => typeof id === "string" && folderIdSet.has(id)
      )
      const merged = new Set(valid)
      for (const ancestor of currentAncestors) merged.add(ancestor)
      return Array.from(merged)
    } catch {
      return allFolderIds
    }
  }, [storedRaw, allFolderIds, folderIdSet, currentAncestors, currentId])

  const hrefs = React.useMemo(() => {
    const map = new Map<string, string | undefined>()
    hrefById(treeItems, map)
    return map
  }, [treeItems])
  const [treeMenu, setTreeMenu] = React.useState<{
    item: NocsTreeItem
    x: number
    y: number
  } | null>(null)
  const treeMenuRef = React.useRef<HTMLDivElement>(null)
  const treeMenuReturnFocusRef = React.useRef<HTMLElement | null>(null)

  const closeTreeMenu = React.useCallback((restoreFocus = false) => {
    setTreeMenu(null)
    const prev = treeMenuReturnFocusRef.current
    treeMenuReturnFocusRef.current = null
    if (restoreFocus && prev && document.contains(prev)) {
      requestAnimationFrame(() => prev.focus())
    }
  }, [])

  React.useEffect(() => {
    if (!treeMenu) return
    requestAnimationFrame(() => {
      treeMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    })
    function close(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") {
          event.preventDefault()
          closeTreeMenu(true)
        }
        return
      }
      if (
        event instanceof MouseEvent &&
        treeMenuRef.current &&
        treeMenuRef.current.contains(event.target as Node)
      ) {
        return
      }
      closeTreeMenu(false)
    }
    window.addEventListener("mousedown", close)
    window.addEventListener("keydown", close)
    return () => {
      window.removeEventListener("mousedown", close)
      window.removeEventListener("keydown", close)
    }
  }, [treeMenu, closeTreeMenu])

  function handleTreeMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      treeMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []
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
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 px-2.5">
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeSlug={activeSlug}
          onNavigate={closeMobile}
        />
        {onCollapse ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Collapse sidebar"
                  className="size-7 shrink-0 rounded-[6px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                  onClick={onCollapse}
                >
                  <PanelLeftIcon className="size-4" />
                </Button>
              }
            />
            <TooltipContent side="right">Collapse sidebar</TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      <div className="px-2.5 pb-1.5">
        <button
          type="button"
          onClick={onSearch}
          className="group flex h-8 w-full items-center gap-2 rounded-[6px] border border-border/80 bg-background/85 px-2.5 text-left text-[13px] text-muted-foreground shadow-[0_1px_1px_rgba(0,0,0,0.02)] transition-colors hover:border-input hover:bg-background hover:text-foreground"
          aria-label="Search documents"
        >
          <SearchIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">Search</span>
          <PlatformKbd
            keyName="K"
            className="h-[18px] border-0 bg-muted/90 px-1 text-[10px] font-medium text-muted-foreground"
          />
        </button>
      </div>

      <div className="px-2 pb-1">
        <Link
          href={`/w/${activeSlug}`}
          onClick={closeMobile}
          className={cn(
            "flex h-[30px] items-center gap-2 rounded-[6px] px-2 text-[13.5px] transition-colors",
            pathname === `/w/${activeSlug}`
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "font-medium text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
          )}
        >
          <HomeIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">Home</span>
        </Link>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-3 pb-1 pt-2.5">
          <Link
            href={`/w/${activeSlug}`}
            onClick={closeMobile}
            className="inline-flex min-h-6 items-center text-[11.5px] font-medium text-muted-foreground/90 transition-colors hover:text-foreground"
          >
            Documents
          </Link>
          <span className="text-[11px] tabular-nums text-muted-foreground/75">
            {(root.children ?? []).length}
          </span>
        </div>
        <div
          className="nocs-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3"
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) closeMobile?.()
          }}
        >
          {treeItems.length === 0 ? (
            <p className="px-2 py-6 text-xs leading-5 text-muted-foreground">
              No documents in this workspace yet.
            </p>
          ) : (
            <Tree
              aria-label="Workspace documents"
              items={treeItems}
              current={currentId}
              expanded={expandedIds}
              onExpandedChange={(next) => writeStoredExpanded(activeSlug, next)}
              onAction={(value) => {
                const href = hrefs.get(String(value ?? ""))
                if (href) {
                  closeMobile?.()
                  router.push(href)
                }
              }}
              className="nocs-tree w-full max-w-none"
            >
              <TreeRows
                items={treeItems}
                onContextItem={(item, x, y) => {
                  if (document.activeElement instanceof HTMLElement) {
                    treeMenuReturnFocusRef.current = document.activeElement
                  }
                  setTreeMenu({ item, x, y })
                }}
              />
            </Tree>
          )}
        </div>
      </div>

      {treeMenu ? (
        <div
          ref={treeMenuRef}
          role="menu"
          aria-label={`Actions for ${treeMenu.item.label}`}
          onKeyDown={handleTreeMenuKeyDown}
          style={{
            position: "fixed",
            left: Math.min(
              treeMenu.x,
              typeof window !== "undefined" ? window.innerWidth - 208 : treeMenu.x
            ),
            top: Math.min(
              treeMenu.y,
              typeof window !== "undefined" ? window.innerHeight - 220 : treeMenu.y
            ),
          }}
          className="z-50 w-48 overscroll-contain rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
        >
          <div className="truncate px-2 py-1 text-xs font-medium text-muted-foreground">
            {treeMenu.item.kind === "folder" ? "Folder" : "Document"}
          </div>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              const target = treeMenu.item.href
              setTreeMenu(null)
              closeMobile?.()
              if (target) router.push(target)
            }}
          >
            <ExternalLinkIcon className="size-4" /> Open
          </button>
          {treeMenu.item.kind === "document" && treeMenu.item.canEdit ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                const id = treeMenu.item.value
                setTreeMenu(null)
                closeMobile?.()
                router.push(`/w/${activeSlug}/d/${id}/edit?mode=visual`)
              }}
            >
              <PencilIcon className="size-4" /> Edit
            </button>
          ) : null}
          {treeMenu.item.kind === "document" ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                const id = treeMenu.item.value
                setTreeMenu(null)
                closeMobile?.()
                router.push(`/w/${activeSlug}/d/${id}/history`)
              }}
            >
              <HistoryIcon className="size-4" /> History
            </button>
          ) : null}
          {treeMenu.item.canManage ? (
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              onClick={() => {
                const id = treeMenu.item.value
                const segment = treeMenu.item.kind === "folder" ? "f" : "d"
                setTreeMenu(null)
                closeMobile?.()
                router.push(`/w/${activeSlug}/${segment}/${id}/access`)
              }}
            >
              <ShieldCheckIcon className="size-4" /> Access
            </button>
          ) : null}
          {treeMenu.item.kind === "document" ? (
            <>
              <div className="my-1 h-px bg-border" />
              <a
                href={`/api/documents/${treeMenu.item.value}/raw`}
                download
                role="menuitem"
                onClick={() => setTreeMenu(null)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent hover:text-accent-foreground"
              >
                <DownloadIcon className="size-4" /> Download Markdown
              </a>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="shrink-0 px-2 pb-2 pt-1">
        <nav aria-label="Workspace settings" className="mb-1 flex flex-col gap-0.5">
          <Link
            href="/settings/tokens"
            onClick={closeMobile}
            className={cn(
              "flex h-[28px] items-center gap-2 rounded-[6px] px-2 text-[13px] transition-colors",
              pathname === "/settings/tokens"
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
            )}
          >
            <SettingsIcon className="size-3.5 shrink-0" />
            <span className="truncate">Settings</span>
          </Link>
          {user.isAdmin ? (
            <Link
              href="/admin/workspaces"
              onClick={closeMobile}
              className={cn(
                "flex h-[28px] items-center gap-2 rounded-[6px] px-2 text-[13px] transition-colors",
                pathname.startsWith("/admin")
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
              )}
            >
              <ShieldIcon className="size-3.5 shrink-0" />
              <span className="truncate">Administration</span>
            </Link>
          ) : null}
        </nav>
        <div className="flex items-center gap-1 border-t border-sidebar-border pt-1.5">
          <AccountMenu user={user} className="flex-1" />
          <ThemeMenu />
        </div>
      </div>
    </div>
  )
}

export function AppShell({
  user,
  workspaces,
  activeSlug,
  root,
  children,
}: {
  user: ShellUser
  workspaces: ShellWorkspace[]
  activeSlug: string
  root: ShellTreeNode
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const currentId = React.useMemo(() => {
    const match = /\/(?:d|f)\/([0-9a-f-]{36})/i.exec(pathname)
    return match?.[1] ?? null
  }, [pathname])
  const collapsed = React.useSyncExternalStore(
    subscribeSidebar,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot
  )
  const [mobileOpenPath, setMobileOpenPath] = React.useState<string | null>(null)
  const mobileOpen = mobileOpenPath === pathname
  const setMobileOpen = React.useCallback(
    (open: boolean) => setMobileOpenPath(open ? pathname : null),
    [pathname]
  )
  const [searchOpen, setSearchOpen] = React.useState(false)

  React.useEffect(() => {
    try {
      document.cookie = `nocs_last_workspace=${encodeURIComponent(activeSlug)}; Path=/; Max-Age=31536000; SameSite=Lax`
    } catch {
      // A cookie failure must not affect navigation.
    }
  }, [activeSlug])

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setSearchOpen((value) => !value)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const activeWorkspace = workspaces.find((workspace) => workspace.slug === activeSlug)

  return (
    <ShellActionsProvider
      value={{
        openMobileNav: () => setMobileOpen(true),
        openSearch: () => setSearchOpen(true),
      }}
    >
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm font-medium text-foreground shadow-md focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <div className="flex h-dvh w-full overflow-hidden bg-background">
        <aside
          className={cn(
            "hidden h-dvh shrink-0 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-150 md:flex md:flex-col",
            collapsed ? "w-14" : "w-[240px]"
          )}
        >
          {collapsed ? (
            <CollapsedSidebar
              user={user}
              onExpand={() => setSidebarCollapsedStored(false)}
              onSearch={() => setSearchOpen(true)}
            />
          ) : (
            <SidebarContent
              user={user}
              workspaces={workspaces}
              activeSlug={activeSlug}
              root={root}
              currentId={currentId}
              pathname={pathname}
              onCollapse={() => setSidebarCollapsedStored(true)}
              onSearch={() => setSearchOpen(true)}
            />
          )}
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-[280px] border-sidebar-border bg-sidebar p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
              <SheetDescription>Workspace documents and account</SheetDescription>
            </SheetHeader>
            <SidebarContent
              user={user}
              workspaces={workspaces}
              activeSlug={activeSlug}
              root={root}
              currentId={currentId}
              pathname={pathname}
              onSearch={() => {
                setMobileOpen(false)
                setSearchOpen(true)
              }}
              closeMobile={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>

        <main id="main-content" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>

      <SearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        workspaceSlug={activeSlug}
        workspaceName={activeWorkspace?.name ?? "this workspace"}
      />
      <AgentBridge />
    </ShellActionsProvider>
  )
}
