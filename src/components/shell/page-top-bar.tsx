import Link from "next/link"
import { ChevronRightIcon, EllipsisIcon, FileTextIcon } from "lucide-react"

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

function CrumbSegment({
  crumb,
  last,
}: {
  crumb: TopBarCrumb
  last: boolean
}) {
  if (last || !crumb.href) {
    return (
      <span
        aria-current={last ? "page" : undefined}
        className={cn(
          "inline-flex min-w-0 items-center gap-1.5 truncate rounded-md px-1.5 py-0.5",
          last ? "font-medium text-foreground" : "text-muted-foreground"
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
    )
  }

  return (
    <Link
      href={crumb.href}
      dir="auto"
      className="truncate rounded-md px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      {crumb.label}
    </Link>
  )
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
  const collapseMiddle = crumbs.length > 3
  const hiddenMiddle = collapseMiddle ? crumbs.slice(1, -2) : []
  const desktopTail = collapseMiddle ? crumbs.slice(-2) : crumbs.slice(1)

  return (
    <header
      data-slot="page-topbar"
      className={cn(
        "flex h-12 shrink-0 items-center gap-2 bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/85 md:px-4",
        borderless ? "border-b border-transparent" : "border-b border-border/80",
        className
      )}
    >
      <SidebarTrigger className="-ml-1 md:hidden" />
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 flex-1 items-center gap-0.5 text-[13px] leading-5"
      >
        {/* Mobile breadcrumb: ellipsis menu for ancestors + current */}
        {crumbs.length > 1 ? (
          <span className="flex shrink-0 items-center sm:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Show folder path"
                    className="size-7 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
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
                    ) : (
                      <DropdownMenuItem key={`${crumb.label}-mobile-${index}`} disabled>
                        <span className="truncate">{crumb.label}</span>
                      </DropdownMenuItem>
                    )
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <ChevronRightIcon
              aria-hidden="true"
              className="mx-0.5 size-3.5 shrink-0 text-muted-foreground/45"
            />
          </span>
        ) : null}

        {/* Mobile current crumb */}
        {crumbs.length > 0 ? (
          <span className="flex min-w-0 items-center sm:hidden">
            <CrumbSegment crumb={crumbs[crumbs.length - 1]!} last />
          </span>
        ) : null}

        {/* Desktop breadcrumb with middle collapse when depth > 3 */}
        {crumbs.length > 0 ? (
          <span className="hidden min-w-0 items-center gap-0.5 sm:flex">
            <span className="flex min-w-0 max-w-[160px] items-center">
              <CrumbSegment crumb={crumbs[0]!} last={crumbs.length === 1} />
            </span>

            {collapseMiddle ? (
              <>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="mx-0.5 size-3.5 shrink-0 text-muted-foreground/45"
                />
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Show intermediate folders"
                        className="size-6 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                      />
                    }
                  >
                    <EllipsisIcon className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Folder path</DropdownMenuLabel>
                      {hiddenMiddle.map((crumb, index) =>
                        crumb.href ? (
                          <DropdownMenuItem
                            key={`${crumb.label}-mid-${index}`}
                            render={<Link href={crumb.href} dir="auto" />}
                          >
                            <span className="truncate">{crumb.label}</span>
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem key={`${crumb.label}-mid-${index}`} disabled>
                            <span className="truncate">{crumb.label}</span>
                          </DropdownMenuItem>
                        )
                      )}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null}

            {desktopTail.map((crumb, index) => {
              const last = index === desktopTail.length - 1
              return (
                <span
                  key={`${crumb.label}-desk-${index}`}
                  className={cn(
                    "flex min-w-0 items-center gap-0.5",
                    last ? "max-w-[320px] lg:max-w-[420px]" : "max-w-[180px]"
                  )}
                >
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="mx-0.5 size-3.5 shrink-0 text-muted-foreground/45"
                  />
                  <CrumbSegment crumb={crumb} last={last} />
                </span>
              )
            })}
          </span>
        ) : null}
      </nav>
      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      ) : null}
    </header>
  )
}
