"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  LogOutIcon,
  MoonIcon,
  PanelLeftIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  SquarePenIcon,
  SunIcon,
} from "lucide-react"
import { cn } from "cn"

import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { NocsMark } from "@/components/shared/nocs-mark"
import { PlatformKbd } from "@/components/shared/platform-kbd"
import type { ShellUser, ShellWorkspace } from "@/components/shell/shell-types"
import { Button } from "@/components/ui/button"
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useNocsTheme, type ThemeChoice } from "@/hooks/use-theme"

export function ThemeMenu({ compact = false }: { compact?: boolean }) {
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
                    "rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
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

export function AccountMenu({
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
              "min-w-0 gap-2 rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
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

export function WorkspaceSwitcher({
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
            className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-[7px] px-1.5 text-left transition-colors hover:bg-sidebar-accent"
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-[6px] bg-primary text-[11px] font-semibold text-primary-foreground shadow-[0_1px_2px_rgba(17,122,70,0.2)]">
              {active?.name.slice(0, 1).toUpperCase() ?? "N"}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
              {active?.name ?? "Workspace"}
            </span>
            <ChevronRightIcon className="size-3 shrink-0 rotate-90 text-muted-foreground" />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="w-[216px]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((workspace) => (
            <DropdownMenuItem
              key={workspace.slug}
              render={<Link href={`/w/${workspace.slug}`} onClick={onNavigate} />}
            >
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-[6px] text-[11px] font-semibold",
                  workspace.slug === activeSlug
                    ? "bg-primary text-primary-foreground"
                    : "bg-accent text-accent-foreground"
                )}
              >
                {workspace.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
              {workspace.slug === activeSlug ? (
                <CheckIcon className="size-4 text-primary" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function CollapsedSidebar({
  user,
  activeSlug,
  canCreate,
  onExpand,
  onSearch,
  onNew,
}: {
  user: ShellUser
  activeSlug: string
  canCreate: boolean
  onExpand: () => void
  onSearch: () => void
  onNew: () => void
}) {
  return (
    <div className="flex h-full flex-col items-center gap-1.5 py-3">
      <Link href={`/w/${activeSlug}`} aria-label="Nocs home" className="mb-1">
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
        <TooltipContent side="right">Expand sidebar ([)</TooltipContent>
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
      {canCreate ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Create in workspace"
                onClick={onNew}
                className="rounded-full"
              >
                <SquarePenIcon />
              </Button>
            }
          />
          <TooltipContent side="right">New document or folder</TooltipContent>
        </Tooltip>
      ) : null}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Recents"
              render={<Link href={`/w/${activeSlug}/recents`} />}
            >
              <ClockIcon />
            </Button>
          }
        />
        <TooltipContent side="right">Recents</TooltipContent>
      </Tooltip>
      <div className="flex-1" />
      <ThemeMenu compact />
      <AccountMenu user={user} compact />
    </div>
  )
}
