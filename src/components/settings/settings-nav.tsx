"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  KeyRoundIcon,
  LayersIcon,
  SearchIcon,
  UsersIcon,
  UsersRoundIcon,
} from "lucide-react"

import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { cn } from "cn"

type NavItem = {
  href: string
  label: string
  keywords: string[]
  icon: React.ReactNode
}

export function SettingsRail({
  isAdmin,
  userName,
  userIsAgent = false,
}: {
  isAdmin: boolean
  userName?: string
  userIsAgent?: boolean
}) {
  const pathname = usePathname()
  const [query, setQuery] = React.useState("")
  const q = query.trim().toLowerCase()

  const accountItems: NavItem[] = [
    {
      href: "/settings/tokens",
      label: "Tokens & MCP",
      keywords: ["tokens", "mcp", "bearer", "api", "key", "agent"],
      icon: <KeyRoundIcon className="size-4 shrink-0" />,
    },
  ]

  const orgItems: NavItem[] = [
    {
      href: "/admin/workspaces",
      label: "Workspaces",
      keywords: ["workspaces", "repos", "admin", "teamspaces"],
      icon: <LayersIcon className="size-4 shrink-0" />,
    },
    {
      href: "/admin/users",
      label: "People & agents",
      keywords: ["people", "users", "agents", "members", "accounts"],
      icon: <UsersIcon className="size-4 shrink-0" />,
    },
    {
      href: "/admin/groups",
      label: "Groups",
      keywords: ["groups", "teams", "roles", "membership"],
      icon: <UsersRoundIcon className="size-4 shrink-0" />,
    },
  ]

  const matches = (item: NavItem) =>
    !q ||
    item.label.toLowerCase().includes(q) ||
    item.keywords.some((kw) => kw.includes(q))

  const visibleAccount = accountItems.filter(matches)
  const visibleOrg = isAdmin ? orgItems.filter(matches) : []

  const renderLink = (item: NavItem) => {
    const active = pathname === item.href
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-[30px] items-center gap-2 rounded-[6px] px-2 text-[13.5px] transition-colors",
          active
            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
        )}
      >
        <span className={cn(active ? "text-foreground" : "text-muted-foreground")}>
          {item.icon}
        </span>
        <span className="truncate">{item.label}</span>
      </Link>
    )
  }

  return (
    <>
      {/* Desktop Notion-style Settings rail (#F8F8F7 light / #202020 dark) */}
      <aside
        aria-label="Settings navigation"
        className="hidden w-[224px] shrink-0 border-r border-sidebar-border bg-sidebar/75 px-3 py-4 lg:block"
      >
        <div className="relative mb-4">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search settings"
            aria-label="Search settings"
            className="h-8 w-full rounded-[6px] border border-border/80 bg-background/85 pl-8 pr-2.5 text-[13px] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:bg-background"
          />
        </div>

        <div className="space-y-5">
          {visibleAccount.length > 0 || (!q && userName) ? (
            <div>
              <p className="px-2 pb-1 text-[11.5px] font-medium text-muted-foreground">
                Account
              </p>
              {userName && !q ? (
                <div className="mb-1 flex h-[30px] items-center gap-2 px-2">
                  <IdentityAvatar
                    name={userName}
                    kind={userIsAgent ? "agent" : "person"}
                    size="xs"
                  />
                  <span className="min-w-0 truncate text-[13.5px] font-medium text-foreground">
                    {userName}
                  </span>
                </div>
              ) : null}
              <nav className="flex flex-col gap-0.5">{visibleAccount.map(renderLink)}</nav>
            </div>
          ) : null}

          {visibleOrg.length > 0 ? (
            <div>
              <p className="px-2 pb-1 text-[11.5px] font-medium text-muted-foreground">
                Organization
              </p>
              <nav className="flex flex-col gap-0.5">{visibleOrg.map(renderLink)}</nav>
            </div>
          ) : null}

          {visibleAccount.length === 0 && visibleOrg.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">No matching settings.</p>
          ) : null}
        </div>
      </aside>

      {/* Compact horizontal nav on smaller screens */}
      <nav
        aria-label="Settings navigation"
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border/80 bg-background px-4 py-2 lg:hidden"
      >
        {accountItems.map(renderLink)}
        {isAdmin ? orgItems.map(renderLink) : null}
      </nav>
    </>
  )
}
