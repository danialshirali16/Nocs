"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowUpRightIcon, BellIcon, BotIcon, CheckCheckIcon, KeyRoundIcon } from "lucide-react"

import { markAgentInboxSeenAction } from "@/app/actions/workspace-ux"
import type { ShellAgentActivity } from "@/components/shell/shell-types"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatRelativeTime } from "@/lib/display"
import { cn } from "cn"

export function AgentActivityPopover({
  workspaceId,
  activity,
  onNavigate,
}: {
  workspaceId: string
  activity: ShellAgentActivity
  onNavigate?: () => void
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [seenKey, setSeenKey] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const activityKey = `${activity.lastSeenAt ?? ""}:${activity.unreadCount}:${activity.items[0]?.revision ?? ""}`
  const seenLocally = seenKey === activityKey
  const effectiveUnread = seenLocally ? 0 : activity.unreadCount

  async function handleMarkSeen() {
    if (pending || effectiveUnread === 0) return
    setPending(true)
    setSeenKey(activityKey)
    await markAgentInboxSeenAction({ workspaceId })
    setPending(false)
    router.refresh()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={
                    effectiveUnread > 0
                      ? `Agent activity (${effectiveUnread} unread)`
                      : "Agent activity"
                  }
                  className="relative size-7 shrink-0 rounded-[7px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                >
                  <BellIcon className="size-4" />
                  {effectiveUnread > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-1 flex size-2 rounded-full bg-primary ring-2 ring-sidebar"
                    />
                  ) : null}
                </Button>
              }
            />
          }
        />
        <TooltipContent side="bottom">
          {effectiveUnread > 0
            ? `Agent activity · ${effectiveUnread} new`
            : "Agent activity"}
        </TooltipContent>
      </Tooltip>

      <PopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="w-[336px] gap-0 overflow-hidden rounded-xl border border-border bg-popover p-0 shadow-[0_12px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.5)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/80 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <BotIcon className="size-4 text-primary" aria-hidden="true" />
            <span className="text-[13px] font-semibold text-foreground">Agent activity</span>
            {effectiveUnread > 0 ? (
              <span className="rounded-full bg-accent-subtle px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-accent-subtle-foreground">
                {effectiveUnread} new
              </span>
            ) : null}
          </div>
          {effectiveUnread > 0 ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => void handleMarkSeen()}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              <CheckCheckIcon className="size-3.5" aria-hidden="true" />
              Mark seen
            </button>
          ) : null}
        </div>

        {activity.items.length === 0 ? (
          <div className="px-4 py-6 text-center">
            <div className="mx-auto flex size-9 items-center justify-center rounded-full bg-accent-subtle text-accent-subtle-foreground">
              <BotIcon className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-[13px] font-medium text-foreground">
              No recent agent edits
            </p>
            <p className="mt-1 text-[12px] leading-5 text-muted-foreground">
              Authorized MCP edits in this workspace appear here with direct diff links.
            </p>
            <Link
              href="/settings/tokens"
              onClick={() => {
                setOpen(false)
                onNavigate?.()
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1 text-[12px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <KeyRoundIcon className="size-3 text-muted-foreground" aria-hidden="true" />
              Manage MCP tokens
            </Link>
          </div>
        ) : (
          <ul className="nocs-scroll max-h-[340px] divide-y divide-border/70 overflow-y-auto">
            {activity.items.map((item) => {
              const isUnread = !seenLocally && item.unread
              return (
                <li
                  key={`${item.documentId}-${item.revision}`}
                  className={cn(
                    "px-3.5 py-2.5 transition-colors hover:bg-accent/50",
                    isUnread && "bg-accent-subtle/30"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isUnread ? (
                          <span
                            aria-hidden="true"
                            className="size-1.5 shrink-0 rounded-full bg-primary"
                          />
                        ) : null}
                        <Link
                          href={item.documentHref}
                          onClick={() => {
                            setOpen(false)
                            onNavigate?.()
                          }}
                          className="truncate text-[13px] font-medium text-foreground hover:underline"
                        >
                          {item.title}
                        </Link>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {item.authorName}
                        {item.source === "mcp" ? " · MCP" : ""}
                        {item.locationLabel ? ` · ${item.locationLabel}` : ""} ·{" "}
                        {formatRelativeTime(item.date)}
                      </p>
                    </div>
                    <Link
                      href={item.diffHref}
                      onClick={() => {
                        setOpen(false)
                        onNavigate?.()
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <span>Review diff</span>
                      <ArrowUpRightIcon className="size-3 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}
