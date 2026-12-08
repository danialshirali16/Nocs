import Link from "next/link"
import { EllipsisIcon, FileTextIcon } from "lucide-react"

import { SidebarTrigger } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "cn"

export type TopBarCrumb = {
  label: string
  href?: string
  icon?: "document" | "folder"
}

export function PageTopBar({
  crumbs,
  actions,
  borderless = false,
  className,
}: {
  crumbs: TopBarCrumb[]
  actions?: React.ReactNode
  borderless?: boolean
  className?: string
}) {
  return (
    <header
      data-slot="page-topbar"
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/85 md:px-4",
        borderless ? "border-b border-transparent" : "border-b border-border/80",
        className
      )}
    >
      <SidebarTrigger className="-ml-1 md:hidden" />
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-1 items-center gap-0.5 text-[13.5px] leading-5"
      >
        {crumbs.length > 2 ? (
          <span className="flex shrink-0 items-center sm:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Show folder path"
                    className="size-7 rounded-[5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  />
                }
              >
                <EllipsisIcon />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Location</DropdownMenuLabel>
                  {crumbs.slice(0, -1).map((crumb, index) =>
                    crumb.href ? (
                      <DropdownMenuItem
                        key={`${crumb.label}-mobile-${index}`}
                        render={<Link href={crumb.href} dir="auto" />}
                      >
                        <span className="truncate">{crumb.label}</span>
                      </DropdownMenuItem>
                    ) : null
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        ) : null}
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1
          return (
            <span
              key={`${crumb.label}-${index}`}
              className={cn(
                "min-w-0 items-center gap-0.5",
                last ? "flex" : "hidden sm:flex"
              )}
            >
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className="hidden select-none px-0.5 text-[13px] text-muted-foreground/45 sm:inline"
                >
                  /
                </span>
              ) : null}
              {last || !crumb.href ? (
                <span
                  aria-current={last ? "page" : undefined}
                  className={cn(
                    "inline-flex min-w-0 items-center gap-1.5 truncate rounded-[5px] px-1.5 py-0.5",
                    last ? "font-normal text-foreground" : "text-muted-foreground"
                  )}
                >
                  {crumb.icon === "document" ? (
                    <FileTextIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground/80"
                    />
                  ) : null}
                  <span dir="auto" className="truncate">
                    {crumb.label}
                  </span>
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  dir="auto"
                  className="truncate rounded-[5px] px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {crumb.label}
                </Link>
              )}
            </span>
          )
        })}
      </nav>
      {actions ? (
        <div className="flex shrink-0 items-center gap-1">{actions}</div>
      ) : null}
    </header>
  )
}
