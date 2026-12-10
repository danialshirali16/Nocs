import Link from "next/link"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"

import { CompareControls } from "@/components/history/compare-controls"
import { DiffView, diffStats } from "@/components/history/diff-view"
import { ActorAttribution } from "@/components/shared/actor-attribution"
import { PageTopBar, type TopBarCrumb } from "@/components/shell/page-top-bar"
import { Button } from "@/components/ui/button"
import { formatDateTime, versionOrdinal } from "@/lib/display"
import type { RevisionView } from "@/server/documents/service"

export function actorSource(source: string | null): "web" | "mcp" | "recovery" | null {
  if (source === "web" || source === "mcp" || source === "recovery") return source
  return null
}

export function actorKind(value: string | null): "user" | "agent" | "system" | null {
  if (value === "user" || value === "agent" || value === "system") return value
  return null
}

export function readableSubject(subject: string): string {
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

export function HistoryCompareView({
  workspaceSlug,
  docId,
  documentTitle,
  baseCrumbs,
  documentHref,
  returnToHistoryHref,
  revisions,
  diffFrom,
  diffTo,
  diffText,
  diffError,
}: {
  workspaceSlug: string
  docId: string
  documentTitle: string
  baseCrumbs: TopBarCrumb[]
  documentHref: string
  returnToHistoryHref: string
  revisions: RevisionView[]
  diffFrom: string | null
  diffTo: string | undefined
  diffText: string | null
  diffError: string | null
}) {
  const stats = diffText ? diffStats(diffText) : { additions: 0, deletions: 0 }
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
              workspaceSlug={workspaceSlug}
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
            ) : diffText ? (
              <DiffView diff={diffText} />
            ) : (
              <p className="text-sm text-muted-foreground">Choose two versions to compare.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
