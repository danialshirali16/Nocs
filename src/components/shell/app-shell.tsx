"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  ClockIcon,
  HomeIcon,
  KeyRoundIcon,
  PanelLeftIcon,
  PinOffIcon,
  SearchIcon,
  ShieldIcon,
  SquarePenIcon,
} from "lucide-react"

import { togglePinAction } from "@/app/actions/workspace-ux"
import { AgentBridge } from "@/components/agent/agent-bridge"
import { ItemIconBadge } from "@/components/shared/item-icon-badge"
import { PlatformKbd } from "@/components/shared/platform-kbd"
import { AgentActivityPopover } from "@/components/shell/agent-activity-popover"
import { GlobalCreateDialog } from "@/components/shell/global-create-dialog"
import { HelpShortcutsDialog } from "@/components/shell/help-shortcuts-dialog"
import { SearchDialog } from "@/components/shell/search-dialog"
import { ShellActionsProvider } from "@/components/shell/shell-context"
import type {
  ShellAgentActivity,
  ShellEditableFolder,
  ShellPinnedItem,
  ShellTreeNode,
  ShellUser,
  ShellWorkspace,
} from "@/components/shell/shell-types"
import { SidebarContextMenu } from "@/components/shell/sidebar-context-menu"
import {
  AccountMenu,
  CollapsedSidebar,
  ThemeMenu,
  WorkspaceSwitcher,
} from "@/components/shell/sidebar-menus"
import {
  ancestorFolderIds,
  collectFolders,
  getSidebarCollapsedServerSnapshot,
  getSidebarCollapsedSnapshot,
  hrefById,
  isEditableElement,
  readStoredExpandedRaw,
  setSidebarCollapsedStored,
  subscribeSidebar,
  subscribeTreeExpansion,
  toTreeItems,
  writeStoredExpanded,
  type NocsTreeItem,
} from "@/components/shell/sidebar-storage"
import { TreeRows } from "@/components/shell/sidebar-tree"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Tree } from "@ui-sdk/react/tree"
import { cn } from "cn"

export type {
  ShellAgentActivity,
  ShellEditableFolder,
  ShellPinnedItem,
  ShellTreeNode,
  ShellUser,
  ShellWorkspace,
}

const EMPTY_ACTIVITY: ShellAgentActivity = {
  items: [],
  unreadCount: 0,
  lastSeenAt: null,
}

function SidebarContent({
  user,
  workspaces,
  workspaceId,
  activeSlug,
  root,
  pins,
  agentActivity,
  canCreate,
  currentId,
  pathname,
  onCollapse,
  onSearch,
  onNew,
  closeMobile,
}: {
  user: ShellUser
  workspaces: ShellWorkspace[]
  workspaceId: string
  activeSlug: string
  root: ShellTreeNode
  pins: ShellPinnedItem[]
  agentActivity: ShellAgentActivity
  canCreate: boolean
  currentId: string | null
  pathname: string
  onCollapse?: () => void
  onSearch: () => void
  onNew: () => void
  closeMobile?: () => void
}) {
  const router = useRouter()
  const pinnedIdSet = React.useMemo(() => new Set(pins.map((pin) => pin.id)), [pins])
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

  async function handleTogglePin(itemId: string, nextPinned: boolean) {
    const result = await togglePinAction({ itemId, pinned: nextPinned })
    if (!result.ok) {
      toast.error(result.error.message)
      return
    }
    toast.success(nextPinned ? "Pinned to sidebar" : "Removed from Pinned")
    router.refresh()
  }

  const isHome = pathname === `/w/${activeSlug}`
  const isRecents = pathname === `/w/${activeSlug}/recents`

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top workspace row with compact Search, Agent Activity bell, and Collapse */}
      <div className="flex h-12 shrink-0 items-center gap-0.5 px-2.5">
        <WorkspaceSwitcher
          workspaces={workspaces}
          activeSlug={activeSlug}
          onNavigate={closeMobile}
        />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Search documents"
                onClick={onSearch}
                className="size-7 shrink-0 rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              >
                <SearchIcon className="size-4" />
              </Button>
            }
          />
          <TooltipContent side="bottom">
            Search (<PlatformKbd keyName="K" className="h-4 min-w-4 px-1 text-[10px]" />)
          </TooltipContent>
        </Tooltip>
        {workspaceId ? (
          <AgentActivityPopover
            workspaceId={workspaceId}
            activity={agentActivity}
            onNavigate={closeMobile}
          />
        ) : null}
        {onCollapse ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Collapse sidebar"
                  className="size-7 shrink-0 rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                  onClick={onCollapse}
                >
                  <PanelLeftIcon className="size-4" />
                </Button>
              }
            />
            <TooltipContent side="bottom">Collapse sidebar ([)</TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      {/* Global New pill — only shown when caller can edit at least one folder */}
      {canCreate ? (
        <div className="px-2.5 pb-2.5">
          <button
            type="button"
            onClick={onNew}
            className="flex h-8.5 w-full items-center justify-center gap-2 rounded-full border border-border/90 bg-background px-3 text-[13px] font-medium text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-input/60 hover:bg-accent/70 active:scale-[0.99] dark:bg-card dark:hover:bg-accent"
          >
            <SquarePenIcon aria-hidden="true" className="size-3.5 text-primary" />
            <span>New</span>
          </button>
        </div>
      ) : null}

      {/* Primary views */}
      <nav aria-label="Workspace navigation" className="flex flex-col gap-0.5 px-2 pb-1">
        <Link
          href={`/w/${activeSlug}`}
          onClick={closeMobile}
          className={cn(
            "flex h-[31px] items-center gap-2 rounded-[7px] px-2 text-[13.5px] transition-colors",
            isHome
              ? "bg-accent-subtle/75 font-medium text-accent-subtle-foreground"
              : "font-medium text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
          )}
        >
          <HomeIcon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0",
              isHome ? "text-accent-subtle-foreground" : "text-muted-foreground"
            )}
          />
          <span className="truncate">Home</span>
        </Link>
        <Link
          href={`/w/${activeSlug}/recents`}
          onClick={closeMobile}
          className={cn(
            "flex h-[31px] items-center gap-2 rounded-[7px] px-2 text-[13.5px] transition-colors",
            isRecents
              ? "bg-accent-subtle/75 font-medium text-accent-subtle-foreground"
              : "font-medium text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
          )}
        >
          <ClockIcon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0",
              isRecents ? "text-accent-subtle-foreground" : "text-muted-foreground"
            )}
          />
          <span className="truncate">Recents</span>
        </Link>
      </nav>

      {/* Scrollable body: Pinned + Documents Tree */}
      <div className="nocs-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-3">
        {pins.length > 0 ? (
          <section aria-label="Pinned" className="pt-2.5">
            <div className="flex items-center justify-between px-2 pb-1">
              <span className="text-[11.5px] font-medium text-muted-foreground/90">Pinned</span>
            </div>
            <ul className="flex flex-col gap-0.5">
              {pins.map((pin) => {
                const active = currentId === pin.id
                return (
                  <li key={pin.id} className="group/pin relative flex items-center">
                    <Link
                      href={pin.href}
                      onClick={closeMobile}
                      className={cn(
                        "flex h-[31px] min-w-0 flex-1 items-center gap-2 rounded-[7px] px-2 pr-7 text-[13.5px] transition-colors",
                        active
                          ? "bg-accent-subtle/75 font-medium text-accent-subtle-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                      )}
                    >
                      <ItemIconBadge
                        presentation={pin.presentation}
                        kind={pin.kind}
                        size="xs"
                      />
                      <span dir="auto" className="min-w-0 flex-1 truncate">
                        {pin.title}
                      </span>
                    </Link>
                    <button
                      type="button"
                      aria-label={`Unpin ${pin.title}`}
                      onClick={() => void handleTogglePin(pin.id, false)}
                      className="absolute right-1 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-sidebar-accent hover:text-foreground focus-visible:opacity-100 group-hover/pin:opacity-100"
                    >
                      <PinOffIcon className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}

        <div className="flex items-center justify-between px-2 pb-1 pt-3">
          <Link
            href={`/w/${activeSlug}`}
            onClick={closeMobile}
            className="inline-flex min-h-5 items-center text-[11.5px] font-medium text-muted-foreground/90 transition-colors hover:text-foreground"
          >
            Documents
          </Link>
          <span className="text-[11px] tabular-nums text-muted-foreground/75">
            {(root.children ?? []).length}
          </span>
        </div>

        <div
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) closeMobile?.()
          }}
        >
          {treeItems.length === 0 ? (
            <p className="px-2 py-5 text-xs leading-5 text-muted-foreground">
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
        <SidebarContextMenu
          menuRef={treeMenuRef}
          item={treeMenu.item}
          x={treeMenu.x}
          y={treeMenu.y}
          activeSlug={activeSlug}
          isPinned={pinnedIdSet.has(treeMenu.item.value)}
          onClose={() => setTreeMenu(null)}
          onTogglePin={(itemId, nextPinned) => void handleTogglePin(itemId, nextPinned)}
          onNavigate={(href) => {
            closeMobile?.()
            router.push(href)
          }}
        />
      ) : null}

      {/* Lower system navigation & quiet footer */}
      <div className="shrink-0 px-2 pb-2.5 pt-1">
        <nav aria-label="Workspace settings" className="mb-1.5 flex flex-col gap-0.5">
          <Link
            href="/settings/tokens"
            onClick={closeMobile}
            className={cn(
              "flex h-[29px] items-center gap-2 rounded-[7px] px-2 text-[13px] transition-colors",
              pathname === "/settings/tokens"
                ? "bg-accent-subtle/75 font-medium text-accent-subtle-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
            )}
          >
            <KeyRoundIcon className="size-3.5 shrink-0" />
            <span className="truncate">Tokens & MCP</span>
          </Link>
          {user.isAdmin ? (
            <Link
              href="/admin/workspaces"
              onClick={closeMobile}
              className={cn(
                "flex h-[29px] items-center gap-2 rounded-[7px] px-2 text-[13px] transition-colors",
                pathname.startsWith("/admin")
                  ? "bg-accent-subtle/75 font-medium text-accent-subtle-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"
              )}
            >
              <ShieldIcon className="size-3.5 shrink-0" />
              <span className="truncate">Administration</span>
            </Link>
          ) : null}
        </nav>
        <div className="flex items-center gap-0.5 border-t border-sidebar-border pt-2">
          <AccountMenu user={user} className="flex-1" />
          <ThemeMenu />
          <HelpShortcutsDialog onNavigate={closeMobile} />
        </div>
      </div>
    </div>
  )
}

export function AppShell({
  user,
  workspaces,
  workspaceId = "",
  activeSlug,
  root,
  pins = [],
  agentActivity = EMPTY_ACTIVITY,
  editableFolders = [],
  children,
}: {
  user: ShellUser
  workspaces: ShellWorkspace[]
  workspaceId?: string
  activeSlug: string
  root: ShellTreeNode
  pins?: ShellPinnedItem[]
  agentActivity?: ShellAgentActivity
  editableFolders?: ShellEditableFolder[]
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const currentId = React.useMemo(() => {
    const match = /\/(?:d|f)\/([0-9a-f-]{36})/i.exec(pathname)
    return match?.[1] ?? null
  }, [pathname])
  const currentFolderContextId = React.useMemo(() => {
    const folderMatch = /\/f\/([0-9a-f-]{36})/i.exec(pathname)
    if (folderMatch?.[1]) return folderMatch[1]
    if (currentId) {
      const ancestors = ancestorFolderIds(root.children ?? [], currentId)
      if (ancestors.length > 0) return ancestors[ancestors.length - 1]
    }
    return root.id
  }, [pathname, currentId, root])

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
  const [createOpen, setCreateOpen] = React.useState(false)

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
        return
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key === "[" &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault()
        setSidebarCollapsedStored(!getSidebarCollapsedSnapshot())
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const activeWorkspace = workspaces.find((workspace) => workspace.slug === activeSlug)
  const canCreate = editableFolders.length > 0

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
            collapsed ? "w-14" : "w-[244px]"
          )}
        >
          {collapsed ? (
            <CollapsedSidebar
              user={user}
              activeSlug={activeSlug}
              canCreate={canCreate}
              onExpand={() => setSidebarCollapsedStored(false)}
              onSearch={() => setSearchOpen(true)}
              onNew={() => setCreateOpen(true)}
            />
          ) : (
            <SidebarContent
              user={user}
              workspaces={workspaces}
              workspaceId={workspaceId}
              activeSlug={activeSlug}
              root={root}
              pins={pins}
              agentActivity={agentActivity}
              canCreate={canCreate}
              currentId={currentId}
              pathname={pathname}
              onCollapse={() => setSidebarCollapsedStored(true)}
              onSearch={() => setSearchOpen(true)}
              onNew={() => setCreateOpen(true)}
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
              workspaceId={workspaceId}
              activeSlug={activeSlug}
              root={root}
              pins={pins}
              agentActivity={agentActivity}
              canCreate={canCreate}
              currentId={currentId}
              pathname={pathname}
              onSearch={() => {
                setMobileOpen(false)
                setSearchOpen(true)
              }}
              onNew={() => {
                setMobileOpen(false)
                setCreateOpen(true)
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
        pins={pins}
        root={root}
      />
      {canCreate ? (
        <GlobalCreateDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          workspaceSlug={activeSlug}
          editableFolders={editableFolders}
          defaultFolderId={currentFolderContextId}
        />
      ) : null}
      <AgentBridge />
    </ShellActionsProvider>
  )
}
