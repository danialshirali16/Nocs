import Link from "next/link"
import { notFound } from "next/navigation"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  GitCompareIcon,
  HistoryIcon,
} from "lucide-react"

import { ActorAttribution, actorTypeLabel, sourceLabel } from "@/components/shared/actor-attribution"
import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { SidePanel } from "@/components/shared/side-panel"
import { TechnicalDetails } from "@/components/shared/technical-details"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CompareControls } from "@/components/history/compare-controls"
import { DiffView, diffStats } from "@/components/history/diff-view"
import { RestoreButton } from "@/components/history/restore-button"
import { RevisionEvidenceCard } from "@/components/history/revision-evidence-card"
import { RevisionDetailTabs } from "@/components/history/revision-inspector"
import { Markdown } from "@/components/documents/markdown"
import { ReaderArticle, type LatestRevision } from "@/components/documents/reading-view"
import { ReaderScrollMemory } from "@/components/documents/reader-scroll-memory"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { pageActor } from "@/server/auth/current"
import { getWorkspaceBySlug } from "@/server/db/repo"
import {
  documentDiff,
  documentHistory,
  documentMeta,
  listFolder,
  readDocument,
  readDocumentAtRevision,
} from "@/server/documents/service"
import { getRevisionEvidence } from "@/server/evidence/service"
import { isAppError } from "@/server/errors"
import {
  displayDocumentTitle,
  formatDateTime,
  formatRelativeTime,
  versionOrdinal,
} from "@/lib/display"
import { cn } from "cn"

export const dynamic = "force-dynamic"

function actorSource(source: string | null): "web" | "mcp" | "recovery" | null {
  if (source === "web" || source === "mcp" || source === "recovery") return source
  return null
}

function actorKind(value: string | null): "user" | "agent" | "system" | null {
  if (value === "user" || value === "agent" || value === "system") return value
  return null
}

function readableSubject(subject: string): string {
  if (subject.startsWith("Create ")) return "Created document"
  if (subject.startsWith("Update ")) return "Updated document"
  if (subject.startsWith("Restore ")) return "Restored an earlier version"
  return subject
}

function VersionCard({
  label,
  version,
  authorName,
  actorType,
  source,
  date,
  current,
}: {
  label: string
  version: string
  authorName: string
  actorType: string | null
  source: string | null
  date: string
  current: boolean
}) {
  return (
    <div className="min-w-0 flex-1 rounded-lg border border-border bg-panel p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span className="text-xs font-medium text-foreground">{version}</span>
      </div>
      <div className="mt-2.5">
        <ActorAttribution
          name={authorName}
          actorType={actorKind(actorType)}
          source={actorSource(source)}
          date={date}
          showTime={false}
          size="sm"
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {current ? "Current version" : formatDateTime(date)}
      </p>
    </div>
  )
}

export default async function HistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspace: string; docId: string }>
  searchParams: Promise<{
    from?: string
    to?: string
    revision?: string
    compare?: string
  }>
}) {
  const { workspace, docId } = await params
  const query = await searchParams
  const actor = await pageActor()
  const ws = getWorkspaceBySlug(workspace)
  if (!ws) notFound()

  let meta: Awaited<ReturnType<typeof documentMeta>> | null = null
  let document: Awaited<ReturnType<typeof readDocument>> | null = null
  let history: Awaited<ReturnType<typeof documentHistory>> | null = null
  try {
    meta = documentMeta(actor, docId)
    if (meta.item.workspace_id !== ws.id) notFound()
    document = await readDocument(actor, docId)
    history = await documentHistory(actor, docId)
  } catch (error) {
    if (isAppError(error)) notFound()
    throw error
  }
  if (!meta || !document || !history) notFound()

  const revisions = history.revisions
  const current = history.currentRevision
  const latest: LatestRevision | null = revisions[0]
    ? {
        revision: revisions[0].revision,
        authorName: revisions[0].authorName,
        actorType: revisions[0].actorType,
        source: revisions[0].source,
        date: revisions[0].date,
      }
    : null

  const folderCrumbs: TopBarCrumb[] = []
  if (document.parentId) {
    try {
      const parent = listFolder(actor, document.parentId)
      for (const [index, crumb] of parent.breadcrumbs.entries()) {
        if (index === 0 && crumb.name === ws.name) continue
        folderCrumbs.push({ label: crumb.name, href: `/w/${ws.slug}/f/${crumb.id}` })
      }
    } catch {
      // Keep the workspace and document crumbs.
    }
  }
  const heading = /^#\s+(.+)$/m.exec(document.content)?.[1]?.trim()
  const documentTitle = heading || displayDocumentTitle(document.name)
  const baseCrumbs: TopBarCrumb[] = [
    { label: ws.name, href: `/w/${ws.slug}` },
    ...folderCrumbs,
    { label: documentTitle, href: `/w/${ws.slug}/d/${docId}` },
  ]
  const documentHref = `/w/${ws.slug}/d/${docId}`
  const historyHref = `/w/${ws.slug}/d/${docId}/history`

  const compareMode = query.compare === "1"
  const selectedRevision =
    revisions.find((revision) => revision.revision === query.revision) ??
    revisions.find((revision) => revision.revision === query.to) ??
    revisions[0] ??
    null
  const selectedIndex = selectedRevision
    ? revisions.findIndex((revision) => revision.revision === selectedRevision.revision)
    : -1
  const olderRevision =
    selectedIndex >= 0 && selectedIndex + 1 < revisions.length
      ? revisions[selectedIndex + 1]
      : null

  let diff: Awaited<ReturnType<typeof documentDiff>> | null = null
  let diffError: string | null = null
  const diffFrom = compareMode
    ? query.from || revisions[1]?.revision || null
    : olderRevision?.revision ?? null
  const diffTo = compareMode
    ? query.to || current || revisions[0]?.revision
    : selectedRevision?.revision
  if (diffFrom !== undefined && diffTo) {
    try {
      diff = await documentDiff(actor, docId, {
        from: diffFrom || undefined,
        to: diffTo,
      })
    } catch (error) {
      diffError = isAppError(error) ? error.message : "Could not load the comparison"
    }
  }

  let selectedPreviewContent: string | null = null
  let selectedEvidence: Awaited<ReturnType<typeof getRevisionEvidence>> = null
  if (!compareMode && selectedRevision) {
    try {
      selectedPreviewContent = await readDocumentAtRevision(
        actor,
        docId,
        selectedRevision.revision
      )
    } catch {
      selectedPreviewContent = null
    }
    try {
      selectedEvidence = await getRevisionEvidence(actor, docId, selectedRevision.revision)
    } catch {
      selectedEvidence = null
    }
  }

  const returnToHistoryHref = `${historyHref}?revision=${selectedRevision?.revision ?? ""}`
  const compareHref = `${historyHref}?compare=1&from=${
    olderRevision?.revision ?? diffFrom ?? ""
  }&to=${selectedRevision?.revision ?? current ?? ""}`

  if (compareMode) {
    const stats = diff ? diffStats(diff.diff) : { additions: 0, deletions: 0 }
    const toRevision =
      revisions.find((revision) => revision.revision === (diffTo ?? "")) ?? revisions[0]
    const fromRevision = revisions.find((revision) => revision.revision === diffFrom)
    return (
      <div className="flex h-full min-h-0 flex-col bg-background">
        <PageTopBar
          borderless
          crumbs={[
            ...baseCrumbs,
            { label: "History", href: returnToHistoryHref },
            { label: "Compare" },
          ]}
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
                render={<Link href={returnToHistoryHref} aria-label="Back to history" />}
              >
                <ArrowLeftIcon className="size-3.5 text-muted-foreground" />
                <span className="hidden sm:inline">Back to history</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-[5px] border-border bg-background px-2.5 text-[13px] font-medium hover:bg-accent"
                render={<Link href={documentHref} aria-label="Return to document" />}
              >
                <span className="hidden sm:inline">Return to document</span>
                <span className="sm:hidden">Document</span>
              </Button>
            </>
          }
        />
        <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1040px] px-6 pb-24 pt-7 sm:px-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[12.5px] font-medium text-muted-foreground">Version comparison</p>
                <h1 className="mt-1 text-[1.75rem] leading-9 font-bold tracking-[-0.025em] text-foreground">
                  {documentTitle}
                </h1>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs font-medium">
                <span className="rounded bg-diff-add px-2 py-0.5 text-diff-add-foreground">
                  +{stats.additions}
                </span>
                <span className="rounded bg-diff-remove px-2 py-0.5 text-diff-remove-foreground">
                  −{stats.deletions}
                </span>
              </div>
            </div>

            <div className="mt-5 border-y border-border/80 py-4">
              <CompareControls
                workspaceSlug={ws.slug}
                documentId={docId}
                revisions={revisions.map((revision) => ({
                  revision: revision.revision,
                  authorName: revision.authorName,
                  source: revision.source,
                  date: revision.date,
                  current: revision.current,
                }))}
                from={diffFrom ?? null}
                to={diffTo ?? ""}
              />
            </div>

            {fromRevision && toRevision ? (
              <div className="mt-4 grid items-center gap-2 sm:grid-cols-[1fr_24px_1fr]">
                <VersionCard
                  label="From"
                  version={versionOrdinal(
                    revisions.findIndex((item) => item.revision === fromRevision.revision),
                    revisions.length
                  )}
                  authorName={fromRevision.authorName}
                  actorType={fromRevision.actorType}
                  source={fromRevision.source}
                  date={fromRevision.date}
                  current={fromRevision.current}
                />
                <ArrowRightIcon className="mx-auto hidden size-4 text-muted-foreground sm:block" />
                <VersionCard
                  label="To"
                  version={versionOrdinal(
                    revisions.findIndex((item) => item.revision === toRevision.revision),
                    revisions.length
                  )}
                  authorName={toRevision.authorName}
                  actorType={toRevision.actorType}
                  source={toRevision.source}
                  date={toRevision.date}
                  current={toRevision.current}
                />
              </div>
            ) : null}

            <div className="mt-4">
              {diffError ? (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-3 text-xs text-destructive"
                >
                  {diffError}
                </p>
              ) : diff ? (
                <DiffView diff={diff.diff} />
              ) : (
                <p className="text-sm text-muted-foreground">Choose two versions to compare.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  const panelStats = diff ? diffStats(diff.diff) : null
  const comparisonSummary = selectedRevision
    ? olderRevision
      ? `Comparing ${olderRevision.authorName} (${formatRelativeTime(olderRevision.date)}) → ${selectedRevision.authorName} (${selectedRevision.current ? "Current" : formatRelativeTime(selectedRevision.date)})`
      : `Initial version by ${selectedRevision.authorName}`
    : null

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        borderless
        crumbs={[...baseCrumbs, { label: "History" }]}
        actions={
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
            render={<Link href={documentHref} aria-label="Back to document" />}
          >
            <ArrowLeftIcon className="size-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">Back to document</span>
          </Button>
        }
      />

      <div className="flex min-h-0 flex-1 border-t border-border/75">
        <ReaderScrollMemory
          key={document.id}
          documentId={document.id}
          className="nocs-scroll hidden min-w-0 flex-1 overflow-y-auto min-[1400px]:block"
        >
          <div className="mx-auto w-full max-w-[788px] px-6 pb-28 pt-10 sm:px-10 md:pt-14">
            <ReaderArticle document={document} latest={latest} />
          </div>
        </ReaderScrollMemory>

        <SidePanel
          title="History"
          count={revisions.length}
          icon={<HistoryIcon className="size-4" />}
          closeHref={documentHref}
          closeLabel="Close history"
          actions={
            <Button
              variant="ghost"
              size="xs"
              render={<Link href={compareHref} aria-label="Compare versions" />}
            >
              <GitCompareIcon />
              Compare versions
            </Button>
          }
        >
          {revisions.length === 0 ? (
            <div className="p-4 text-[13px] leading-6 text-muted-foreground">
              No revisions yet. Saving a change creates the first one.
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="nocs-scroll max-h-[42%] shrink-0 overflow-y-auto border-b border-border p-1.5">
                {revisions.map((revision, index) => {
                  const selected = revision.revision === selectedRevision?.revision
                  const agent = revision.actorType === "agent"
                  const restorable =
                    meta.access.edit.allowed && !revision.current && Boolean(current)
                  const restoredIndex = revision.restoreOf
                    ? revisions.findIndex((item) => item.revision === revision.restoreOf)
                    : -1
                  return (
                    <div
                      key={revision.revision}
                      className={cn(
                        "flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors",
                        selected ? "bg-accent text-accent-foreground" : "hover:bg-muted/70"
                      )}
                    >
                      <IdentityAvatar
                        name={revision.authorName}
                        kind={revision.actorType === "agent" ? "agent" : revision.actorType === "system" ? "system" : "person"}
                        size="sm"
                      />
                      <Link
                        href={`${historyHref}?revision=${revision.revision}`}
                        className="min-w-0 flex-1 rounded-sm"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "truncate text-[13px] font-medium",
                              selected ? "text-accent-foreground" : "text-foreground"
                            )}
                          >
                            {revision.authorName}
                          </span>
                          {revision.current ? (
                            <Badge
                              variant="secondary"
                              className="h-4.5 rounded bg-success/12 px-1.5 text-[10px] font-medium text-success"
                            >
                              Current
                            </Badge>
                          ) : null}
                          {agent ? (
                            <Badge
                              variant="secondary"
                              className="h-4.5 rounded border border-border/80 bg-secondary px-1.5 text-[10px] font-medium text-foreground"
                            >
                              {actorTypeLabel(revision.actorType)}
                            </Badge>
                          ) : null}
                          {revision.restoreOf ? (
                            <Badge
                              variant="outline"
                              className="h-4.5 rounded px-1.5 text-[10px]"
                            >
                              {restoredIndex >= 0
                                ? `Restore of ${versionOrdinal(restoredIndex, revisions.length)}`
                                : "Restore of earlier version"}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {readableSubject(revision.subject)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {versionOrdinal(index, revisions.length)} ·{" "}
                          {sourceLabel(actorSource(revision.source))} ·{" "}
                          {formatRelativeTime(revision.date)}
                        </p>
                      </Link>
                      {restorable ? (
                        <RestoreButton
                          documentId={docId}
                          targetRevision={revision.revision}
                          baseRevision={current ?? ""}
                          workspaceSlug={ws.slug}
                          label="Restore"
                          compact
                          requiresApproval={meta.approvalPolicy.required && !meta.canApprove}
                        />
                      ) : null}
                    </div>
                  )
                })}
              </div>

              <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto p-3.5">
                {selectedRevision ? (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">Selected version</p>
                      <span className="text-xs font-medium text-foreground">
                        {versionOrdinal(Math.max(0, selectedIndex), revisions.length)}
                        {selectedRevision.current ? " · Current" : ""}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-[15px] font-semibold leading-5 text-foreground">
                      {readableSubject(selectedRevision.subject)}
                    </h2>
                    <div className="mt-1.5">
                      <ActorAttribution
                        name={selectedRevision.authorName}
                        actorType={actorKind(selectedRevision.actorType)}
                        source={actorSource(selectedRevision.source)}
                        date={selectedRevision.date}
                        size="sm"
                      />
                    </div>
                    {selectedRevision.approverName ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Approved by{" "}
                        <span className="font-medium text-foreground">
                          {selectedRevision.approverName}
                        </span>
                      </p>
                    ) : null}
                    {selectedRevision.restoreOf ? (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Restored from{" "}
                        {(() => {
                          const restoredIndex = revisions.findIndex(
                            (item) => item.revision === selectedRevision.restoreOf
                          )
                          return restoredIndex >= 0
                            ? versionOrdinal(restoredIndex, revisions.length)
                            : "an earlier version"
                        })()}
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {meta.access.edit.allowed &&
                      !selectedRevision.current &&
                      current ? (
                        <RestoreButton
                          documentId={docId}
                          targetRevision={selectedRevision.revision}
                          baseRevision={current}
                          workspaceSlug={ws.slug}
                          label="Restore this version"
                          requiresApproval={meta.approvalPolicy.required && !meta.canApprove}
                        />
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        render={<Link href={compareHref} />}
                      >
                        <GitCompareIcon /> Compare versions
                      </Button>
                    </div>

                    {selectedEvidence ? (
                      <RevisionEvidenceCard
                        workspaceSlug={ws.slug}
                        evidence={selectedEvidence}
                      />
                    ) : null}

                    <RevisionDetailTabs
                      key={`${selectedRevision.revision}-${Boolean(query.revision)}-${revisions.length >= 2}`}
                      defaultTab={query.revision || revisions.length >= 2 ? "changes" : "preview"}
                      additions={panelStats?.additions ?? null}
                      deletions={panelStats?.deletions ?? null}
                      comparisonSummary={comparisonSummary}
                      changesContent={
                        diffError ? (
                          <p role="alert" className="text-xs text-destructive">
                            {diffError}
                          </p>
                        ) : diff ? (
                          <DiffView diff={diff.diff} compact />
                        ) : (
                          <p className="rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                            This is the first recorded version.
                          </p>
                        )
                      }
                      previewContent={
                        selectedPreviewContent ? (
                          <Markdown content={selectedPreviewContent} compact />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Preview unavailable for this revision.
                          </p>
                        )
                      }
                    />

                    <TechnicalDetails
                      className="mt-3"
                      rows={[
                        ["Revision", selectedRevision.revision],
                        ["Subject", selectedRevision.subject],
                        ["Author", selectedRevision.authorEmail],
                        ["Actor type", actorTypeLabel(selectedRevision.actorType) ?? "Person"],
                        ["Source", sourceLabel(actorSource(selectedRevision.source)) ?? "Unknown"],
                        ["Token", selectedRevision.tokenId ?? "—"],
                        ["Proposal", selectedRevision.proposalId ?? "—"],
                        [
                          "Approver",
                          selectedRevision.approverName
                            ? selectedRevision.approverId
                              ? `${selectedRevision.approverName} (${selectedRevision.approverId})`
                              : selectedRevision.approverName
                            : selectedRevision.approverId ?? "—",
                        ],
                        ["Restored from", selectedRevision.restoreOf ?? "—"],
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </SidePanel>
      </div>
    </div>
  )
}
