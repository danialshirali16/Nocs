import { BadgeCheckIcon, BotIcon, ServerIcon } from "lucide-react"

import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatRelativeTime } from "@/lib/display"
import { cn } from "cn"

export type ActorType = "user" | "agent" | "system" | string | null | undefined
export type ActorSource = "web" | "mcp" | "recovery" | string | null | undefined

export function actorKind(actorType: ActorType): "person" | "agent" | "system" {
  if (actorType === "agent") return "agent"
  if (actorType === "system") return "system"
  return "person"
}

export function sourceLabel(
  source: ActorSource,
  mode: "full" | "non-web" = "full"
): string | null {
  if (source === "mcp") return "via MCP"
  if (source === "recovery") return "Recovery"
  if (source === "web" && mode === "full") return "Browser"
  return null
}

export function actorTypeLabel(actorType: ActorType): string | null {
  if (actorType === "agent") return "AI agent"
  if (actorType === "system") return "System"
  return null
}

export function describeActor(input: {
  name: string
  actorType: ActorType
  source: ActorSource
  date?: string | null
  sourceMode?: "full" | "non-web"
}): string {
  const parts = [input.name]
  const type = actorTypeLabel(input.actorType)
  if (type) parts.push(type)
  const source = sourceLabel(input.source, input.sourceMode ?? "full")
  if (source) parts.push(source)
  if (input.date) parts.push(formatRelativeTime(input.date))
  return parts.join(" · ")
}

export function ActorAttribution({
  name,
  actorType,
  source,
  date,
  showAvatar = true,
  showType = true,
  showSource = true,
  showTime = true,
  sourceMode = "full",
  timePrefix,
  verified = false,
  size = "sm",
  className,
}: {
  name: string
  actorType: ActorType
  source: ActorSource
  date?: string | null
  showAvatar?: boolean
  showType?: boolean
  showSource?: boolean
  showTime?: boolean
  sourceMode?: "full" | "non-web"
  timePrefix?: string
  verified?: boolean
  size?: "xs" | "sm"
  className?: string
}) {
  const kind = actorKind(actorType)
  const type = actorTypeLabel(actorType)
  const sourceText = showSource ? sourceLabel(source, sourceMode) : null
  const time = showTime && date ? formatRelativeTime(date) : null

  return (
    <span
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-muted-foreground",
        className
      )}
    >
      {showAvatar ? (
        <IdentityAvatar name={name} kind={kind} size={size} />
      ) : null}
      <span className="truncate font-medium text-foreground">{name}</span>
      {showType && type ? (
        <Badge
          variant="secondary"
          className={cn(
            "h-5 gap-1 rounded px-1.5 text-[11px] font-medium",
            kind === "agent"
              ? "bg-accent-subtle text-accent-subtle-foreground"
              : "bg-secondary text-muted-foreground"
          )}
        >
          {kind === "agent" ? (
            <BotIcon aria-hidden="true" className="size-3" />
          ) : (
            <ServerIcon aria-hidden="true" className="size-3" />
          )}
          {type}
        </Badge>
      ) : null}
      {sourceText ? (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden="true">·</span>
          <span>{sourceText}</span>
        </span>
      ) : null}
      {time ? (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden="true">·</span>
          <span>
            {timePrefix ? `${timePrefix} ` : ""}
            {time}
          </span>
        </span>
      ) : null}
      {verified ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Author identity verified by the server"
                className="relative inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground/85 hover:text-foreground"
              >
                <BadgeCheckIcon aria-hidden="true" className="size-3.5" />
              </button>
            }
          />
          <TooltipContent>Author identity verified by the server</TooltipContent>
        </Tooltip>
      ) : null}
    </span>
  )
}
