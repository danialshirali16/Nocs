import Link from "next/link"
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FileTextIcon,
  HelpCircleIcon,
  LockIcon,
  ShieldAlertIcon,
} from "lucide-react"

import type { ResolvedEditEvidence } from "@/server/evidence/service"

export function RevisionEvidenceCard({
  workspaceSlug,
  evidence,
}: {
  workspaceSlug: string
  evidence: ResolvedEditEvidence
}) {
  const { flags } = evidence

  return (
    <section
      aria-label="Edit evidence"
      className="mt-4 rounded-lg border border-border bg-muted/45 p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[12.5px] font-semibold text-foreground">Edit evidence</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {flags.hasStaleSources ? (
            <span className="inline-flex items-center gap-1 rounded bg-warning/12 px-1.5 py-0.5 text-[11px] font-medium text-warning">
              <AlertTriangleIcon className="size-3" aria-hidden="true" />
              Stale source
            </span>
          ) : null}
          {flags.hasConflictingSources ? (
            <span className="inline-flex items-center gap-1 rounded bg-destructive/12 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
              <ShieldAlertIcon className="size-3" aria-hidden="true" />
              Conflicting
            </span>
          ) : null}
          {flags.hasInferredClaims ? (
            <span className="inline-flex items-center gap-1 rounded bg-warning/12 px-1.5 py-0.5 text-[11px] font-medium text-warning">
              <HelpCircleIcon className="size-3" aria-hidden="true" />
              Inferred · verify
            </span>
          ) : null}
          {!flags.requiresExplicitVerification ? (
            <span className="inline-flex items-center gap-1 rounded bg-success/12 px-1.5 py-0.5 text-[11px] font-medium text-success">
              <CheckCircle2Icon className="size-3" aria-hidden="true" />
              Sources current
            </span>
          ) : null}
        </div>
      </div>

      {evidence.reason ? (
        <div className="mt-2.5">
          <p className="text-[11px] font-medium text-muted-foreground">Reason</p>
          <p className="mt-0.5 leading-5 text-foreground">{evidence.reason}</p>
        </div>
      ) : null}

      {evidence.citations.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-medium text-muted-foreground">Cited sources</p>
          <ul className="mt-1.5 space-y-2">
            {evidence.citations.map((citation) => {
              if (citation.kind === "internal") {
                return (
                  <li
                    key={citation.id}
                    className="rounded-md border border-border bg-background p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/w/${workspaceSlug}/d/${citation.sourceItemId}`}
                        className="inline-flex min-h-6 min-w-0 items-center gap-1.5 font-medium text-foreground hover:underline"
                      >
                        <FileTextIcon
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="truncate">{citation.title}</span>
                      </Link>
                      {citation.status === "conflicting" ? (
                        <span className="rounded bg-destructive/12 px-1.5 py-0.5 text-[10.5px] font-medium text-destructive">
                          Conflicting
                        </span>
                      ) : citation.stale ? (
                        <span className="rounded bg-warning/12 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">
                          Stale · updated since cited
                        </span>
                      ) : (
                        <span className="rounded bg-success/12 px-1.5 py-0.5 text-[10.5px] font-medium text-success">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {citation.path} · cited {citation.citedRevision.slice(0, 8)}
                      {citation.stale && citation.currentRevision
                        ? ` (current ${citation.currentRevision.slice(0, 8)})`
                        : ""}
                    </p>
                    {citation.excerpt ? (
                      <p className="mt-1.5 line-clamp-2 leading-4 text-muted-foreground">
                        {citation.excerpt}
                      </p>
                    ) : null}
                  </li>
                )
              }

              if (citation.kind === "external") {
                return (
                  <li
                    key={citation.id}
                    className="rounded-md border border-border bg-background p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-6 min-w-0 items-center gap-1.5 font-medium text-primary hover:underline"
                      >
                        <ExternalLinkIcon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{citation.label}</span>
                      </a>
                      {citation.status === "conflicting" ? (
                        <span className="rounded bg-destructive/12 px-1.5 py-0.5 text-[10.5px] font-medium text-destructive">
                          Conflicting
                        </span>
                      ) : citation.status === "unverified" ? (
                        <span className="rounded bg-warning/12 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">
                          Unverified
                        </span>
                      ) : (
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                          External
                        </span>
                      )}
                    </div>
                    {citation.summary ? (
                      <p className="mt-1 leading-4 text-muted-foreground">{citation.summary}</p>
                    ) : null}
                  </li>
                )
              }

              return (
                <li
                  key={citation.id}
                  className="rounded-md border border-warning/35 bg-background p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-warning">
                      <HelpCircleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                      {citation.badgeLabel}
                    </span>
                  </div>
                  <p className="mt-1 leading-4 text-foreground">{citation.summary}</p>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {flags.hasUnavailableSources ? (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-md border border-border bg-background px-2.5 py-2 text-[11.5px] leading-4 text-muted-foreground">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {flags.unavailableSourceCount === 1
              ? "1 cited source is unavailable with your current access or has been removed."
              : `${flags.unavailableSourceCount} cited sources are unavailable with your current access or have been removed.`}
          </span>
        </p>
      ) : null}

      {evidence.assumptions.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-medium text-muted-foreground">Assumptions</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 leading-4 text-foreground">
            {evidence.assumptions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {evidence.verifyPoints.length > 0 ? (
        <div className="mt-3">
          <p className="text-[11px] font-medium text-muted-foreground">Reviewer verification points</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 leading-4 text-foreground">
            {evidence.verifyPoints.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
