import Link from "next/link"
import {
  ArrowUpRightIcon,
  BotIcon,
  ClockIcon,
  HistoryIcon,
  LockIcon,
  PencilIcon,
  UserIcon,
} from "lucide-react"

import { ActorAttribution } from "@/components/shared/actor-attribution"
import { DocumentActionsMenu } from "@/components/documents/document-actions"
import { DocumentOutlineRail } from "@/components/documents/document-outline-rail"
import { Markdown } from "@/components/documents/markdown"
import { MobileSectionJump } from "@/components/documents/mobile-section-jump"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { ReaderScrollMemory } from "@/components/documents/reader-scroll-memory"
import { RestoreToastListener } from "@/components/documents/restore-toast-listener"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { DocumentView } from "@/server/documents/service"
import type { EffectiveAccess } from "@/server/acl/resolve"
import {
  displayDocumentTitle,
  extractHeadings,
  formatDateTime,
  formatRelativeTime,
  textLanguage,
} from "@/lib/display"
import { cn } from "cn"

export type LatestRevision = {
  revision: string
  authorName: string
  actorType: string | null
  source: string | null
  date: string
}

export function splitDocument(document: DocumentView): { title: string; body: string } {
  const [firstLine, ...rest] = document.content.split("\n")
  const heading = /^#\s+(.+)$/.exec(firstLine ?? "")
  if (!heading) {
    return {
      title: displayDocumentTitle(document.name),
      body: document.content,
    }
  }
  return {
    title: heading[1]?.trim() || displayDocumentTitle(document.name),
    body: rest.join("\n").replace(/^\n+/, ""),
  }
}

export function ReaderArticle({
  document,
  latest,
  withHeadingIds = false,
  workspaceSlug,
}: {
  document: DocumentView
  latest: LatestRevision | null
  withHeadingIds?: boolean
  workspaceSlug?: string
}) {
  const { title, body } = splitDocument(document)
  const headings = withHeadingIds ? extractHeadings(body) : []
  const updatedIso = latest?.date ?? document.updatedAt
  const editedAbsolute = formatDateTime(updatedIso)
  const editedRelative = formatRelativeTime(updatedIso)
  const rtl = /[\u0590-\u08FF]/.test(title)
  const isAgent = latest?.actorType === "agent"
  const reviewDiffHref =
    workspaceSlug && latest?.revision
      ? `/w/${workspaceSlug}/d/${document.id}/history?revision=${encodeURIComponent(latest.revision)}`
      : workspaceSlug
        ? `/w/${workspaceSlug}/d/${document.id}/history`
        : null

  return (
    <article className="w-full max-w-[708px]">
      <header>
        <h1
          dir="auto"
          lang={textLanguage(title)}
          className="text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground sm:text-[2.5rem] sm:leading-[1.18]"
        >
          {title}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[12px] font-medium text-foreground">
            <ClockIcon aria-hidden="true" className="size-3 text-success" />
            <span>Updated {editedRelative}</span>
          </span>
          {latest ? (
            <span className="text-[12px] text-muted-foreground">
              by {latest.authorName}
              {latest.source === "mcp" ? " · MCP" : ""}
            </span>
          ) : null}
        </div>

        {/* Notion-style compact page properties block */}
        <dl
          className={cn(
            "mt-4 space-y-1 text-[13.5px] leading-5",
            rtl && "text-right"
          )}
        >
          <div
            className={cn(
              "flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-1",
              rtl && "flex-row-reverse"
            )}
          >
            <dt
              className={cn(
                "flex w-[108px] shrink-0 items-center gap-2 text-muted-foreground sm:w-[132px]",
                rtl && "flex-row-reverse"
              )}
            >
              <ClockIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
              <span>Last edited</span>
            </dt>
            <dd className="min-w-0 flex-1 text-foreground">
              <span>{editedAbsolute}</span>
              <span className="ml-2 text-xs text-muted-foreground">· {editedRelative}</span>
            </dd>
          </div>

          {latest ? (
            <div
              className={cn(
                "flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-1",
                rtl && "flex-row-reverse"
              )}
            >
              <dt
                className={cn(
                  "flex w-[108px] shrink-0 items-center gap-2 text-muted-foreground sm:w-[132px]",
                  rtl && "flex-row-reverse"
                )}
              >
                {isAgent ? (
                  <BotIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
                ) : (
                  <UserIcon aria-hidden="true" className="size-3.5 shrink-0 opacity-80" />
                )}
                <span>Updated by</span>
              </dt>
              <dd className={cn("min-w-0 flex-1", rtl && "flex justify-end")}>
                <ActorAttribution
                  name={latest.authorName}
                  actorType={latest.actorType as "user" | "agent" | "system" | null}
                  source={latest.source as "web" | "mcp" | "recovery" | null}
                  showTime={false}
                  sourceMode="non-web"
                  verified
                  size="xs"
                  className="text-[13.5px]"
                />
              </dd>
            </div>
          ) : null}
        </dl>

        {isAgent && latest && reviewDiffHref ? (
          <div
            role="note"
            aria-label="Recent agent update"
            className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-border bg-muted/60 px-3.5 py-2.5 text-[13px]"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-foreground">
              <BotIcon className="size-3.5 shrink-0 text-success" aria-hidden="true" />
              <span className="shrink-0 font-medium">Updated by agent</span>
              <span className="text-muted-foreground">
                · {latest.authorName}
                {latest.source === "mcp" ? " via MCP" : ""} · {editedRelative}
              </span>
            </div>
            <Link
              href={reviewDiffHref}
              className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-border bg-background px-2.5 py-1 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <span>Review diff</span>
              <ArrowUpRightIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        <div className="mt-4 border-b border-border/80" />
        {headings.length >= 2 ? <MobileSectionJump headings={headings} /> : null}
      </header>

      <div className="mt-6">
        {body.trim() ? (
          <Markdown content={body} withHeadingIds={withHeadingIds} />
        ) : (
          <p className="reading text-muted-foreground">
            This document is empty. Use Edit to add Markdown.
          </p>
        )}
      </div>
    </article>
  )
}

export function ReadingView({
  workspaceSlug,
  document,
  access,
  latest,
  crumbs,
}: {
  workspaceSlug: string
  document: DocumentView
  access: EffectiveAccess
  latest: LatestRevision | null
  crumbs: TopBarCrumb[]
}) {
  const editHref = `/w/${workspaceSlug}/d/${document.id}/edit?mode=visual`
  const historyHref = `/w/${workspaceSlug}/d/${document.id}/history`
  const accessHref = `/w/${workspaceSlug}/d/${document.id}/access`
  const { body } = splitDocument(document)
  const headings = extractHeadings(body)
  const showOutline = headings.length >= 2
  const editedShort = formatRelativeTime(latest?.date ?? document.updatedAt)

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background">
      <RestoreToastListener
        documentId={document.id}
        latestAuthor={latest?.authorName ?? null}
      />
      <PageTopBar
        crumbs={crumbs}
        borderless
        actions={
          <>
            <Link
              href={historyHref}
              className="hidden h-7 items-center rounded-[5px] px-2 text-[13px] text-muted-foreground/85 transition-colors hover:bg-accent hover:text-foreground lg:inline-flex"
            >
              Edited {editedShort}
            </Link>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] px-2 text-[13.5px] font-normal text-foreground/90 hover:bg-accent"
              render={<Link href={historyHref} aria-label="History" />}
            >
              <HistoryIcon className="size-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">History</span>
            </Button>
            {access.manage_access.allowed ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 rounded-[5px] px-2 text-[13.5px] font-normal text-foreground/90 hover:bg-accent"
                render={<Link href={accessHref} aria-label="Access" />}
              >
                <LockIcon className="size-3.5 text-muted-foreground" />
                <span className="hidden sm:inline">Access</span>
              </Button>
            ) : null}
            {access.edit.allowed ? (
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1.5 rounded-[5px] border-border bg-background px-2.5 text-[13.5px] font-medium text-foreground shadow-[0_1px_1px_rgba(0,0,0,0.03)] hover:bg-accent"
                render={<Link href={editHref} aria-label="Edit" />}
              >
                <PencilIcon className="size-3.5 text-muted-foreground" />
                <span className="hidden sm:inline">Edit</span>
              </Button>
            ) : (
              <Badge
                variant="secondary"
                className="h-7 rounded-[5px] bg-secondary px-2 text-[12.5px] font-normal text-muted-foreground"
              >
                Read only
              </Badge>
            )}
            <DocumentActionsMenu
              filename={document.name}
              path={document.path}
              revision={latest?.revision ?? document.revision}
              author={latest?.authorName ?? null}
              actorType={latest?.actorType ?? null}
              source={latest?.source ?? null}
              date={latest?.date ?? document.updatedAt}
              downloadHref={`/api/documents/${document.id}/raw`}
            />
          </>
        }
      />
      <ReaderScrollMemory
        key={document.id}
        documentId={document.id}
        className="nocs-scroll min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto w-full max-w-[788px] px-6 pb-28 pt-10 sm:px-10 md:pt-14">
          <ReaderArticle
            document={document}
            latest={latest}
            withHeadingIds={showOutline}
            workspaceSlug={workspaceSlug}
          />
        </div>
      </ReaderScrollMemory>
      {showOutline ? <DocumentOutlineRail headings={headings} /> : null}
    </div>
  )
}
