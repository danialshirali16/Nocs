"use client"

import * as React from "react"
import Link from "next/link"
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckCircle2Icon,
  ClockIcon,
  FileDiffIcon,
  FileTextIcon,
  FlaskConicalIcon,
  GitCommitHorizontalIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  XCircleIcon,
} from "lucide-react"

import { Markdown } from "@/components/documents/markdown"
import { DiffView, diffStats } from "@/components/history/diff-view"
import { ActorAttribution } from "@/components/shared/actor-attribution"
import { PageTopBar } from "@/components/shell/page-top-bar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "cn"
import {
  SAMPLE_PROPOSALS,
  type EvidenceSource,
  type SampleProposal,
} from "./sample-proposals"

type DecisionState = {
  verdict: "approved" | "changes_requested" | "declined"
  note: string
  at: string
  simulatedRevision?: string
}

function sourceStatusBadge(status: EvidenceSource["status"]) {
  switch (status) {
    case "current":
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-success/12 px-1.5 py-0.5 text-[10.5px] font-medium text-success">
          <CheckCircle2Icon className="size-3" aria-hidden="true" />
          Source current
        </span>
      )
    case "stale":
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">
          <ClockIcon className="size-3" aria-hidden="true" />
          Source changed
        </span>
      )
    case "conflicting":
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-destructive/12 px-1.5 py-0.5 text-[10.5px] font-medium text-destructive">
          <ShieldAlertIcon className="size-3" aria-hidden="true" />
          Conflicting evidence
        </span>
      )
    case "unverified":
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">
          <AlertTriangleIcon className="size-3" aria-hidden="true" />
          Inferred · verify
        </span>
      )
  }
}

function proposalKindPill(proposal: SampleProposal) {
  if (proposal.kind === "link_fix") {
    return (
      <span className="inline-flex items-center rounded bg-[#e7f3f8] px-1.5 py-0.5 text-[10.5px] font-medium text-[#2383e2] dark:bg-[#1e3142] dark:text-[#79b8ff]">
        {proposal.kindLabel}
      </span>
    )
  }
  if (proposal.kind === "operational_change") {
    return (
      <span className="inline-flex items-center rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">
        {proposal.kindLabel}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded bg-destructive/12 px-1.5 py-0.5 text-[10.5px] font-medium text-destructive">
      {proposal.kindLabel}
    </span>
  )
}

export function ProposalReviewPrototype({
  reviewerName,
  backHref,
  workspaceName,
}: {
  reviewerName: string
  backHref: string
  workspaceName: string
}) {
  const [selectedId, setSelectedId] = React.useState(SAMPLE_PROPOSALS[0]!.id)
  const [viewTab, setViewTab] = React.useState<"diff" | "current">("diff")
  const [checkedByProposal, setCheckedByProposal] = React.useState<
    Record<string, Record<number, boolean>>
  >({})
  const [notesByProposal, setNotesByProposal] = React.useState<Record<string, string>>({})
  const [decisions, setDecisions] = React.useState<Record<string, DecisionState>>({})

  const active =
    SAMPLE_PROPOSALS.find((proposal) => proposal.id === selectedId) ?? SAMPLE_PROPOSALS[0]!
  const stats = diffStats(active.diff)
  const checkedMap = checkedByProposal[active.id] ?? {}
  const note = notesByProposal[active.id] ?? ""
  const decision = decisions[active.id] ?? null

  const hasStaleOrConflict =
    active.baseStale ||
    active.sources.some((src) => src.status === "stale" || src.status === "conflicting")

  function toggleVerify(index: number) {
    setCheckedByProposal((prev) => ({
      ...prev,
      [active.id]: {
        ...(prev[active.id] ?? {}),
        [index]: !prev[active.id]?.[index],
      },
    }))
  }

  function recordDecision(verdict: DecisionState["verdict"]) {
    const simulatedRevision =
      verdict === "approved" ? `pub${active.number.slice(-2)}f92a` : undefined
    setDecisions((prev) => ({
      ...prev,
      [active.id]: {
        verdict,
        note: note.trim(),
        at: "just now",
        simulatedRevision,
      },
    }))
  }

  function resetAll() {
    setCheckedByProposal({})
    setNotesByProposal({})
    setDecisions({})
    setViewTab("diff")
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <PageTopBar
        borderless
        crumbs={[
          { label: workspaceName, href: backHref },
          { label: "Review prototype" },
        ]}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
              onClick={resetAll}
            >
              <RotateCcwIcon className="size-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Reset prototype</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] px-2 text-[13px] font-normal text-foreground/85 hover:bg-accent"
              render={<Link href={backHref} />}
            >
              <ArrowLeftIcon className="size-3.5 text-muted-foreground" />
              <span className="hidden sm:inline">Back to workspace</span>
            </Button>
          </>
        }
      />

      <div className="folio-scroll min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1060px] px-4 pb-24 pt-5 sm:px-8">
          {/* Prototype disclaimer banner */}
          <div
            role="note"
            className="flex flex-wrap items-start gap-2.5 rounded-lg border border-border bg-secondary/55 px-3.5 py-2.5 text-xs leading-5 text-muted-foreground"
          >
            <FlaskConicalIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-foreground">
                Sample-data prototype · Protected Runbook Review (planned for Business / v0.3)
              </span>{" "}
              — Uses the same Platform Operations sample runbooks as T08/T10. Decisions below are
              simulated in memory and do not modify workspace files.
            </div>
          </div>

          {/* Header */}
          <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[1.625rem] leading-8 font-bold tracking-[-0.025em] text-foreground">
                Proposed runbook updates
              </h1>
              <p className="mt-1 text-[13.5px] leading-5 text-muted-foreground">
                Compare a routine link correction, a substantive operational change, and a stale or
                conflicting proposal before publishing.
              </p>
            </div>
            <div className="text-xs text-muted-foreground">
              Reviewing as <span className="font-medium text-foreground">{reviewerName}</span>
            </div>
          </header>

          {/* Proposal selector tabs */}
          <div
            role="tablist"
            aria-label="Sample proposals"
            className="mt-5 grid gap-2 sm:grid-cols-3"
          >
            {SAMPLE_PROPOSALS.map((proposal) => {
              const selected = proposal.id === active.id
              const itemDecision = decisions[proposal.id]
              return (
                <button
                  key={proposal.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedId(proposal.id)
                    setViewTab("diff")
                  }}
                  className={cn(
                    "flex flex-col items-start rounded-lg border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                    selected
                      ? "border-primary/60 bg-accent/65"
                      : "border-border bg-background hover:bg-accent/40"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-muted-foreground">
                      {proposal.number}
                    </span>
                    {itemDecision ? (
                      <Badge
                        variant="secondary"
                        className={cn(
                          "h-5 rounded px-1.5 text-[10.5px] font-medium",
                          itemDecision.verdict === "approved"
                            ? "bg-success/12 text-success"
                            : itemDecision.verdict === "declined"
                              ? "bg-destructive/12 text-destructive"
                              : "bg-warning/15 text-warning"
                        )}
                      >
                        {itemDecision.verdict === "approved"
                          ? "Approved"
                          : itemDecision.verdict === "declined"
                            ? "Declined"
                            : "Changes requested"}
                      </Badge>
                    ) : (
                      proposalKindPill(proposal)
                    )}
                  </div>
                  <span className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-4.5 text-foreground">
                    {proposal.title}
                  </span>
                  <span className="mt-1 truncate text-[11.5px] text-muted-foreground">
                    {proposal.documentPath}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Active proposal workspace */}
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* Left column: exact diff, base revision check, reason, and current preview */}
            <section aria-labelledby="proposal-title" className="min-w-0 space-y-4">
              <div className="rounded-lg border border-border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {active.number}
                      </span>
                      {proposalKindPill(active)}
                      <span className="text-xs text-muted-foreground">{active.documentPath}</span>
                    </div>
                    <h2
                      id="proposal-title"
                      className="mt-1.5 text-[18px] font-semibold leading-6 tracking-[-0.015em] text-foreground"
                    >
                      {active.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-xs font-medium">
                    <span className="rounded bg-diff-add px-2 py-0.5 text-diff-add-foreground">
                      +{stats.additions}
                    </span>
                    <span className="rounded bg-diff-remove px-2 py-0.5 text-diff-remove-foreground">
                      −{stats.deletions}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/75 pt-3">
                  <ActorAttribution
                    name={active.agentName}
                    actorType="agent"
                    source="mcp"
                    date={active.createdAt}
                    showTime={false}
                    size="sm"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <GitCommitHorizontalIcon className="size-3.5" aria-hidden="true" />
                      Base {active.baseRevision}
                    </span>
                    <span>→</span>
                    <span className="font-mono text-foreground">
                      Current {active.currentRevision}
                    </span>
                    {active.baseStale ? (
                      <span className="rounded bg-destructive/12 px-1.5 py-0.5 text-[10.5px] font-medium text-destructive">
                        Stale base revision
                      </span>
                    ) : (
                      <span className="rounded bg-success/12 px-1.5 py-0.5 text-[10.5px] font-medium text-success">
                        Up to date
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-[13px] leading-5 text-foreground/90">{active.reason}</p>

                {hasStaleOrConflict ? (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs leading-5 text-destructive"
                  >
                    <ShieldAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">
                        {active.baseStale
                          ? "Approval blocked: document changed since this proposal was created."
                          : "Attention: cited evidence has changed or conflicts with this edit."}
                      </p>
                      <p className="mt-0.5 text-destructive/90">
                        {active.baseStale
                          ? `This proposal targets revision ${active.baseRevision}, but the canonical runbook is now at ${active.currentRevision}. A fresh rebased proposal is required before publishing.`
                          : "Inspect the source status on the right before approving."}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Diff / Current runbook tabs */}
              <div className="rounded-lg border border-border bg-background p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Proposal view mode"
                    className="inline-flex rounded-md border border-border bg-secondary/50 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewTab === "diff"}
                      onClick={() => setViewTab("diff")}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                        viewTab === "diff"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <FileDiffIcon className="size-3.5" aria-hidden="true" />
                      Exact diff
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewTab === "current"}
                      onClick={() => setViewTab("current")}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring",
                        viewTab === "current"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <FileTextIcon className="size-3.5" aria-hidden="true" />
                      Current runbook
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    Token {active.tokenLabel}
                  </span>
                </div>

                {viewTab === "diff" ? (
                  <div className="[&_td:last-child]:whitespace-pre-wrap [&_td:last-child]:break-words">
                    <DiffView diff={active.diff} compact />
                  </div>
                ) : (
                  <div className="rounded-lg border border-border/75 bg-background px-4 py-3">
                    <Markdown content={active.currentContent} compact />
                  </div>
                )}
              </div>

              {/* Simulated lineage preview after a decision */}
              {decision ? (
                <div
                  role="status"
                  className={cn(
                    "rounded-lg border p-4 text-xs leading-5",
                    decision.verdict === "approved"
                      ? "border-success/35 bg-success/5"
                      : decision.verdict === "declined"
                        ? "border-destructive/35 bg-destructive/5"
                        : "border-warning/35 bg-warning/5"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-foreground">
                      {decision.verdict === "approved"
                        ? `Simulated publication recorded (${decision.simulatedRevision})`
                        : decision.verdict === "declined"
                          ? "Proposal declined (canonical runbook unchanged)"
                          : "Changes requested (canonical runbook unchanged)"}
                    </p>
                    <span className="text-muted-foreground">{decision.at}</span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {decision.verdict === "approved"
                      ? `History lineage: ${active.number} · Authored by ${active.agentName} (via MCP) · Approved by ${reviewerName}. Previous revision ${active.currentRevision} remains one-click restorable.`
                      : `Decision by ${reviewerName}. No changes were written to ${active.documentPath} or its search index.`}
                  </p>
                  {decision.note ? (
                    <p className="mt-1.5 rounded bg-background/80 px-2.5 py-1.5 text-foreground">
                      Reviewer note: {decision.note}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>

            {/* Right column: evidence, assumptions, verification checklist, and decision controls */}
            <aside className="min-w-0 space-y-4">
              {/* Evidence & Sources */}
              <section
                aria-labelledby="evidence-heading"
                className="rounded-lg border border-border bg-background p-3.5"
              >
                <h3 id="evidence-heading" className="text-[13px] font-semibold text-foreground">
                  Cited sources &amp; evidence
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Internal source links respect your current access permissions.
                </p>
                <ul className="mt-2.5 divide-y divide-border/70">
                  {active.sources.map((src) => (
                    <li key={src.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-medium text-foreground">{src.label}</span>
                        {sourceStatusBadge(src.status)}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                        {src.location} · cited {src.citedRevision}
                        {src.citedRevision !== src.currentRevision
                          ? ` (now ${src.currentRevision})`
                          : ""}
                      </p>
                      <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
                        {src.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Agent assumptions */}
              <section
                aria-labelledby="assumptions-heading"
                className="rounded-lg border border-border bg-background p-3.5"
              >
                <h3 id="assumptions-heading" className="text-[13px] font-semibold text-foreground">
                  Agent assumptions
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-4.5 text-muted-foreground">
                  {active.assumptions.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/70" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Reviewer verification checklist */}
              <section
                aria-labelledby="verify-heading"
                className="rounded-lg border border-border bg-background p-3.5"
              >
                <h3 id="verify-heading" className="text-[13px] font-semibold text-foreground">
                  What to verify before deciding
                </h3>
                <ul className="mt-2 space-y-2">
                  {active.verifyItems.map((item, idx) => (
                    <li key={item}>
                      <label className="flex cursor-pointer items-start gap-2 text-xs leading-4.5 text-foreground">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedMap[idx])}
                          onChange={() => toggleVerify(idx)}
                          className="mt-0.5 size-3.5 shrink-0 rounded border-border accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        />
                        <span className={checkedMap[idx] ? "line-through text-muted-foreground" : ""}>
                          {item}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Decision panel */}
              <section
                aria-labelledby="decision-heading"
                className="rounded-lg border border-border bg-background p-3.5"
              >
                <h3 id="decision-heading" className="text-[13px] font-semibold text-foreground">
                  Reviewer decision
                </h3>
                <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
                  {active.recommendedAction}
                </p>
                <label className="mt-3 block">
                  <span className="text-xs font-medium text-foreground">Decision note (optional)</span>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(event) =>
                      setNotesByProposal((prev) => ({
                        ...prev,
                        [active.id]: event.target.value,
                      }))
                    }
                    placeholder="Record why you approved, requested changes, or declined…"
                    className="mt-1 w-full rounded-[6px] border border-border bg-background px-2.5 py-1.5 text-xs leading-5 text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                  />
                </label>
                <div className="mt-3 flex flex-col gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={active.baseStale}
                    onClick={() => recordDecision("approved")}
                    className="w-full justify-center"
                  >
                    <CheckCircle2Icon className="size-3.5" />
                    {active.baseStale
                      ? "Approval blocked (stale base)"
                      : "Approve & publish"}
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => recordDecision("changes_requested")}
                      className="justify-center"
                    >
                      Request changes
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => recordDecision("declined")}
                      className="justify-center text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <XCircleIcon className="size-3.5" />
                      Decline
                    </Button>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </div>
      </div>
    </div>
  )
}
