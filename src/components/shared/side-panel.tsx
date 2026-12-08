import Link from "next/link"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "cn"

export function SidePanel({
  title,
  count,
  icon,
  actions,
  closeHref,
  closeLabel,
  children,
  className,
  ariaLabel,
}: {
  title: React.ReactNode
  count?: React.ReactNode
  icon?: React.ReactNode
  actions?: React.ReactNode
  closeHref: string
  closeLabel: string
  children: React.ReactNode
  className?: string
  ariaLabel?: string
}) {
  return (
    <aside
      aria-label={ariaLabel ?? (typeof title === "string" ? title : undefined)}
      className={cn(
        "flex min-h-0 w-full shrink-0 flex-col border-border/80 bg-background min-[1400px]:w-[392px] min-[1400px]:border-l",
        className
      )}
    >
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border/80 px-3.5">
        {icon ? <span className="text-muted-foreground">{icon}</span> : null}
        <span className="text-[13.5px] font-semibold text-foreground">{title}</span>
        {count !== undefined ? (
          <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
        ) : null}
        <div className="ml-auto flex items-center gap-1">
          {actions}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="size-7 rounded-[5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label={closeLabel}
                  render={<Link href={closeHref} />}
                >
                  <XIcon className="size-4" />
                </Button>
              }
            />
            <TooltipContent>{closeLabel}</TooltipContent>
          </Tooltip>
        </div>
      </header>
      {children}
    </aside>
  )
}
