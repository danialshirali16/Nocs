import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowUpRightIcon, BotIcon, ClockIcon, EyeIcon } from "lucide-react"

import { ItemIconBadge } from "@/components/shared/item-icon-badge"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import { listRecentDocuments, type RecentDocumentView } from "@/server/documents/service"
import { isAppError } from "@/server/errors"
import { formatRelativeTime } from "@/lib/display"

export const dynamic = "force-dynamic"

function RecentDocRow({
  doc,
  showViewedAt = false,
}: {
  doc: RecentDocumentView
  showViewedAt?: boolean
}) {
  const isAgent = doc.author?.actorType === "agent"
  const diffHref = doc.author?.revision
    ? `${doc.historyHref}?revision=${encodeURIComponent(doc.author.revision)}`
    : doc.historyHref

  return (
    <li className="group flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-accent/55">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <ItemIconBadge presentation={doc.presentation} kind="document" size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link
              href={doc.href}
              dir="auto"
              className="truncate text-[14px] font-medium text-foreground hover:underline"
            >
              {doc.title}
            </Link>
            {doc.locationLabel && doc.locationHref ? (
              <Link
                href={doc.locationHref}
                className="truncate text-[12px] text-muted-foreground hover:text-foreground"
              >
                in {doc.locationLabel}
              </Link>
            ) : null}
            {!doc.canEdit ? (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                Read only
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted-foreground">
            {showViewedAt && doc.viewedAt ? (
              <span>Viewed {formatRelativeTime(doc.viewedAt)}</span>
            ) : (
              <span>Updated {formatRelativeTime(doc.updatedAt)}</span>
            )}
            {doc.author ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  {isAgent ? (
                    <BotIcon className="size-3 text-primary" aria-hidden="true" />
                  ) : null}
                  {doc.author.name}
                  {doc.author.source === "mcp" ? " via MCP" : ""}
                </span>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {isAgent ? (
          <Link
            href={diffHref}
            className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-accent-subtle/60 px-2.5 py-1 text-[12px] font-medium text-accent-subtle-foreground transition-colors hover:bg-accent-subtle"
          >
            <span>Review diff</span>
            <ArrowUpRightIcon className="size-3" aria-hidden="true" />
          </Link>
        ) : (
          <Link
            href={doc.historyHref}
            className="rounded-full px-2.5 py-1 text-[12px] text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
          >
            History
          </Link>
        )}
      </div>
    </li>
  )
}

export default async function RecentsPage({
  params,
}: {
  params: Promise<{ workspace: string }>
}) {
  const { workspace } = await params
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()

  let data: Awaited<ReturnType<typeof listRecentDocuments>> | null = null
  try {
    data = await listRecentDocuments(actor, ws.id, ws.slug, 25)
  } catch (error) {
    if (!isAppError(error)) throw error
  }
  if (!data) notFound()

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        borderless
        crumbs={[{ label: ws.name, href: `/w/${ws.slug}` }, { label: "Recents" }]}
      />
      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[920px] px-6 pb-24 pt-7 sm:px-10">
          <header className="pb-6">
            <h1 className="text-[1.875rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground">
              Recents
            </h1>
            <p className="mt-1 text-[13.5px] text-muted-foreground">
              Authorized documents you recently opened and the latest updates across {ws.name}.
            </p>
          </header>

          {data.personallyViewed.length > 0 ? (
            <section aria-label="Recently viewed by you" className="mb-8">
              <h2 className="mb-2 flex items-center gap-2 px-2.5 text-[12.5px] font-semibold text-muted-foreground">
                <EyeIcon className="size-3.5 text-primary" aria-hidden="true" />
                Viewed by you
              </h2>
              <ul className="divide-y divide-border/60 border-t border-border/75">
                {data.personallyViewed.map((doc) => (
                  <RecentDocRow key={`viewed-${doc.id}`} doc={doc} showViewedAt />
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-label="Recently updated in workspace">
            <h2 className="mb-2 flex items-center gap-2 px-2.5 text-[12.5px] font-semibold text-muted-foreground">
              <ClockIcon className="size-3.5 text-primary" aria-hidden="true" />
              Recently updated in {ws.name}
            </h2>
            {data.workspaceUpdated.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
                <p className="text-[13.5px] font-medium text-foreground">No recent documents</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Documents you create or have access to will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border/60 border-t border-border/75">
                {data.workspaceUpdated.map((doc) => (
                  <RecentDocRow key={`updated-${doc.id}`} doc={doc} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
