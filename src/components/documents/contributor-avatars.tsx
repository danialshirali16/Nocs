import Link from "next/link"
import { BotIcon } from "lucide-react"

import { initialsOf } from "@/components/shared/identity-avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatRelativeTime } from "@/lib/display"
import { cn } from "cn"

export type DocumentContributor = {
  name: string
  actorType: string | null
  source: string | null
  latestDate: string
  latestRevision: string
}

export function ContributorAvatars({
  contributors,
  historyHref,
}: {
  contributors: DocumentContributor[]
  historyHref: string
}) {
  if (contributors.length === 0) return null
  const shown = contributors.slice(0, 3)

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={historyHref}
            aria-label={`Recent contributors: ${shown.map((c) => c.name).join(", ")}`}
            className="hidden items-center -space-x-1.5 rounded-full py-0.5 pl-0.5 pr-1 transition-opacity hover:opacity-85 md:inline-flex"
          >
            {shown.map((contributor, index) => {
              const isAgent = contributor.actorType === "agent"
              return (
                <span
                  key={`${contributor.name}-${index}`}
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-full text-[9.5px] font-semibold ring-2 ring-background",
                    isAgent
                      ? "bg-accent-subtle text-accent-subtle-foreground ring-primary/30"
                      : index === 0
                        ? "bg-foreground/10 text-foreground"
                        : "bg-muted text-muted-foreground"
                  )}
                >
                  {isAgent ? (
                    <BotIcon className="size-3.5" aria-hidden="true" />
                  ) : (
                    initialsOf(contributor.name)
                  )}
                </span>
              )
            })}
          </Link>
        }
      />
      <TooltipContent side="bottom" align="end" className="max-w-[240px]">
        <p className="font-medium">Recent contributors</p>
        <ul className="mt-1 space-y-0.5 text-[11.5px] opacity-90">
          {shown.map((contributor, index) => (
            <li key={`${contributor.name}-tip-${index}`} className="truncate">
              {contributor.name}
              {contributor.source === "mcp" ? " · MCP" : ""} ·{" "}
              {formatRelativeTime(contributor.latestDate)}
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  )
}
