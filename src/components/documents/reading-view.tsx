import Link from "next/link"
import { ArrowUpRightIcon, BotIcon, ClockIcon } from "lucide-react"

import type { DocumentContributor } from "@/components/documents/contributor-avatars"
import { DocumentIconAndControls } from "@/components/documents/document-presentation"
import { DocumentSurface } from "@/components/documents/document-surface"
import { Markdown } from "@/components/documents/markdown"
import { MobileSectionJump } from "@/components/documents/mobile-section-jump"
import { ActorAttribution } from "@/components/shared/actor-attribution"
import type { TopBarCrumb } from "@/components/shell/page-top-bar"
import {
  displayDocumentTitle,
  extractHeadings,
  formatDateTime,
  formatRelativeTime,
  textLanguage,
} from "@/lib/display"
import type { ItemPresentation } from "@/lib/presentation"
import type { EffectiveAccess } from "@/server/acl/resolve"
import type { DocumentView } from "@/server/documents/service"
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
  presentation = null,
}: {
  document: DocumentView
  latest: LatestRevision | null
  withHeadingIds?: boolean
  workspaceSlug?: string
  presentation?: ItemPresentation | null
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
        <DocumentIconAndControls presentation={presentation} />

        <h1
          dir="auto"
          lang={textLanguage(title)}
          className="text-[2rem] leading-[1.2] font-bold tracking-[-0.025em] text-foreground sm:text-[2.375rem] sm:leading-[1.18]"
        >
          {title}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 sm:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[12px] font-medium text-foreground">
            <ClockIcon aria-hidden="true" className="size-3 text-primary" />
            <span>Updated {editedRelative}</span>
          </span>
          {latest ? (
            <span className="text-[12px] text-muted-foreground">
              by {latest.authorName}
              {latest.source === "mcp" ? " · MCP" : ""}
            </span>
          ) : null}
        </div>

        <div
          className={cn(
            "mt-3 hidden flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground sm:flex",
            rtl && "flex-row-reverse"
          )}
        >
          <span title={editedAbsolute} className="inline-flex items-center gap-1.5">
            <ClockIcon aria-hidden="true" className="size-3.5 text-muted-foreground/80" />
            <span>Updated {editedRelative}</span>
          </span>
          {latest ? (
            <>
              <span aria-hidden="true" className="text-border">
                ·
              </span>
              <ActorAttribution
                name={latest.authorName}
                actorType={latest.actorType as "user" | "agent" | "system" | null}
                source={latest.source as "web" | "mcp" | "recovery" | null}
                showTime={false}
                sourceMode="non-web"
                verified
                size="xs"
                className="text-[13px]"
              />
            </>
          ) : null}
          {latest?.revision ? (
            <>
              <span aria-hidden="true" className="text-border">
                ·
              </span>
              <span className="font-mono text-[11.5px] text-muted-foreground/85">
                rev {latest.revision.slice(0, 7)}
              </span>
            </>
          ) : null}
        </div>

        {isAgent && latest && reviewDiffHref ? (
          <div
            role="note"
            aria-label="Recent agent update"
            className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-primary/20 bg-accent-subtle/45 px-3.5 py-2.5 text-[13px]"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-foreground">
              <BotIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span className="shrink-0 font-medium">Updated by agent</span>
              <span className="text-muted-foreground">
                · {latest.authorName}
                {latest.source === "mcp" ? " via MCP" : ""} · {editedRelative}
              </span>
            </div>
            <Link
              href={reviewDiffHref}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
            >
              <span>Review diff</span>
              <ArrowUpRightIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        <div className="mt-5 border-b border-border/75" />
        {headings.length >= 2 ? <MobileSectionJump headings={headings} /> : null}
      </header>

      <div className="mt-6">
        {body.trim() ? (
          <Markdown content={body} withHeadingIds={withHeadingIds} />
        ) : (
          <p className="reading text-muted-foreground">
            This document is empty. Click to start writing Markdown.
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
  contributors = [],
  crumbs,
  presentation = null,
  pinned = false,
  requireApproval = false,
  approvalSourceName = null,
}: {
  workspaceSlug: string
  document: DocumentView
  access: EffectiveAccess
  latest: LatestRevision | null
  contributors?: DocumentContributor[]
  crumbs: TopBarCrumb[]
  presentation?: ItemPresentation | null
  pinned?: boolean
  requireApproval?: boolean
  approvalSourceName?: string | null
}) {
  const { title, body } = splitDocument(document)
  const headings = extractHeadings(body)
  const showOutline = headings.length >= 2

  const readingContent = body.trim() ? (
    <Markdown content={body} withHeadingIds={showOutline} />
  ) : (
    <p className="reading text-muted-foreground">
      {access.edit.allowed
        ? "This document is empty. Click anywhere here or press E to start writing."
        : "This document is empty."}
    </p>
  )

  return (
    <DocumentSurface
      workspaceSlug={workspaceSlug}
      document={document}
      title={title}
      access={access}
      latest={latest}
      contributors={contributors}
      crumbs={crumbs}
      headings={headings}
      initialPresentation={presentation}
      initialPinned={pinned}
      requireApproval={requireApproval}
      approvalSourceName={approvalSourceName}
      readingContent={readingContent}
    />
  )
}
