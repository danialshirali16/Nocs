import { randomUUID } from "node:crypto"
import { z } from "zod"

import type { Actor } from "@/server/auth/actor"
import { effectiveView, loadAclContext, requireEdit, requireView } from "@/server/acl/resolve"
import { workspaceRepoDir } from "@/server/config"
import { tx } from "@/server/db/client"
import {
  getDocument,
  getItem,
  getProposal,
  getRevisionEvidenceRow,
  insertProposal,
  insertProposalCitations,
  insertRevisionEvidence,
  listCitationsByProposal,
  listCitationsByRevisionEvidence,
  listDocumentTitles,
  listRevisionEvidenceForItem,
  type ProposalCitationRow,
  type ProposalRow,
} from "@/server/db/repo"
import { hashContent, isRevisionInHistory, lastTouchRevision, showFile } from "@/server/documents/git"
import { documentTitleFromName } from "@/server/documents/paths"
import { InvalidInputError, NotFoundError } from "@/server/errors"
import { stripMarkdownToPlainText } from "@/lib/display"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const SHA_RE = /^[0-9a-f]{7,64}$/i

const internalCitationInputSchema = z
  .object({
    kind: z.literal("internal"),
    sourceItemId: z.string().regex(UUID_RE, "Invalid source document id"),
    sourceRevision: z.string().regex(SHA_RE, "Invalid source revision").optional(),
    stance: z.enum(["supports", "conflicting"]).optional().default("supports"),
    hunkIndex: z.number().int().min(0).max(500).optional(),
  })
  .strict()

const externalCitationInputSchema = z
  .object({
    kind: z.literal("external"),
    url: z.string().trim().min(1).max(2000),
    label: z.string().trim().max(200).optional(),
    summary: z.string().trim().max(500).optional(),
    stance: z.enum(["supports", "conflicting", "unverified"]).optional().default("supports"),
    hunkIndex: z.number().int().min(0).max(500).optional(),
  })
  .strict()

const inferredCitationInputSchema = z
  .object({
    kind: z.literal("inferred"),
    summary: z.string().trim().min(1).max(500),
    hunkIndex: z.number().int().min(0).max(500).optional(),
  })
  .strict()

export const evidenceCitationInputSchema = z.discriminatedUnion("kind", [
  internalCitationInputSchema,
  externalCitationInputSchema,
  inferredCitationInputSchema,
])

export const editEvidenceInputSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
    assumptions: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    verifyPoints: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    citations: z.array(evidenceCitationInputSchema).max(30).optional(),
  })
  .strict()

export type EvidenceCitationInput = z.input<typeof evidenceCitationInputSchema>
export type EditEvidenceInput = z.input<typeof editEvidenceInputSchema>

export type PreparedCitation =
  | {
      kind: "internal"
      sourceItemId: string
      sourceRevision: string
      stance: "supports" | "conflicting"
      hunkIndex: number | null
    }
  | {
      kind: "external"
      externalUrl: string
      externalLabel: string | null
      claimSummary: string | null
      stance: "supports" | "conflicting" | "unverified"
      hunkIndex: number | null
    }
  | {
      kind: "inferred"
      claimSummary: string
      stance: "unverified"
      hunkIndex: number | null
    }

export type PreparedEditEvidence = {
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  citations: PreparedCitation[]
}

export type ResolvedInternalCitation = {
  id: string
  kind: "internal"
  sourceItemId: string
  title: string
  path: string
  citedRevision: string
  currentRevision: string | null
  stale: boolean
  status: "current" | "stale" | "conflicting"
  excerpt: string | null
  hunkIndex: number | null
}

export type ResolvedExternalCitation = {
  id: string
  kind: "external"
  url: string
  label: string
  summary: string | null
  status: "current" | "conflicting" | "unverified"
  hunkIndex: number | null
}

export type ResolvedInferredCitation = {
  id: string
  kind: "inferred"
  badgeLabel: "Inferred · verify"
  summary: string
  status: "unverified"
  hunkIndex: number | null
}

export type ResolvedCitation =
  | ResolvedInternalCitation
  | ResolvedExternalCitation
  | ResolvedInferredCitation

export type EvidenceFlags = {
  hasStaleSources: boolean
  staleSourceCount: number
  hasConflictingSources: boolean
  conflictingSourceCount: number
  hasInferredClaims: boolean
  inferredClaimCount: number
  hasUnsupportedClaims: boolean
  hasUnavailableSources: boolean
  unavailableSourceCount: number
  requiresExplicitVerification: boolean
}

export type ResolvedEditEvidence = {
  id: string
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  citations: ResolvedCitation[]
  flags: EvidenceFlags
  createdAt: string
}

export type ResolvedProposalView = {
  id: string
  workspaceId: string
  itemId: string
  baseRevision: string
  currentRevision: string | null
  baseStale: boolean
  status: ProposalRow["status"]
  title: string
  proposedContent: string
  proposedHash: string
  proposerUserId: string
  proposerActorType: string
  proposerSource: string
  proposerTokenId: string | null
  reviewerUserId: string | null
  decisionNote: string | null
  decidedAt: string | null
  publishedRevision: string | null
  createdAt: string
  updatedAt: string
  evidence: ResolvedEditEvidence
}

function validateExternalUrl(raw: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new InvalidInputError("External citation URL must be a valid http(s) URL")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new InvalidInputError("External citation URL must use http or https")
  }
  return parsed.toString()
}

function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
  } catch {
    return []
  }
}

function buildLiveExcerpt(markdown: string | null): string | null {
  if (!markdown) return null
  const withoutTitle = markdown.replace(/^#\s+.+\n*/m, "").trim()
  const plain = stripMarkdownToPlainText(withoutTitle || markdown).trim()
  if (!plain) return null
  if (plain.length <= 220) return plain
  return `${plain.slice(0, 217).trimEnd()}…`
}

/**
 * Validates edit evidence at write time.
 * Enforces A3 confidentiality: actors cannot cite internal documents they cannot view
 * (hidden and nonexistent internal items both throw identical NotFoundError).
 * Internal citations store strictly (sourceItemId, sourceRevision) — never cached titles, paths, or excerpts.
 */
export async function prepareEvidenceForWrite(
  actor: Actor,
  workspaceId: string,
  input: EditEvidenceInput | undefined
): Promise<PreparedEditEvidence | null> {
  if (!input) return null
  const parsed = editEvidenceInputSchema.safeParse(input)
  if (!parsed.success) {
    throw new InvalidInputError(parsed.error.issues[0]?.message ?? "Invalid edit evidence")
  }

  const reason = parsed.data.reason?.trim() ?? ""
  const assumptions = (parsed.data.assumptions ?? []).map((item) => item.trim()).filter(Boolean)
  const verifyPoints = (parsed.data.verifyPoints ?? []).map((item) => item.trim()).filter(Boolean)
  const rawCitations = parsed.data.citations ?? []

  if (!reason && assumptions.length === 0 && verifyPoints.length === 0 && rawCitations.length === 0) {
    return null
  }

  const ctx = loadAclContext(actor.userId, workspaceId)
  const repo = workspaceRepoDir(workspaceId)
  const citations: PreparedCitation[] = []

  for (const citation of rawCitations) {
    if (citation.kind === "internal") {
      const sourceItem = ctx.items.get(citation.sourceItemId)
      if (!sourceItem || sourceItem.kind !== "document" || !effectiveView(ctx, sourceItem.id).allowed) {
        // A3: identical error whether the cited item is hidden by ACL, in another workspace, or absent.
        throw new NotFoundError("Cited document not found")
      }

      let sourceRevision = citation.sourceRevision?.trim() ?? ""
      if (sourceRevision) {
        const exists = await isRevisionInHistory(repo, sourceItem.path, sourceRevision)
        if (!exists) {
          throw new InvalidInputError(
            "Cited revision was not found in the source document's history"
          )
        }
      } else {
        sourceRevision =
          getDocument(sourceItem.id)?.current_revision ??
          (await lastTouchRevision(repo, sourceItem.path)) ??
          ""
        if (!sourceRevision) {
          throw new InvalidInputError("Cited document has no committed revision")
        }
      }

      citations.push({
        kind: "internal",
        sourceItemId: sourceItem.id,
        sourceRevision,
        stance: citation.stance ?? "supports",
        hunkIndex: citation.hunkIndex ?? null,
      })
    } else if (citation.kind === "external") {
      const normalizedUrl = validateExternalUrl(citation.url)
      citations.push({
        kind: "external",
        externalUrl: normalizedUrl,
        externalLabel: citation.label?.trim() || null,
        claimSummary: citation.summary?.trim() || null,
        stance: citation.stance ?? "supports",
        hunkIndex: citation.hunkIndex ?? null,
      })
    } else {
      citations.push({
        kind: "inferred",
        claimSummary: citation.summary.trim(),
        stance: "unverified",
        hunkIndex: citation.hunkIndex ?? null,
      })
    }
  }

  return { reason, assumptions, verifyPoints, citations }
}

function toCitationRows(
  target: { proposalId: string } | { revisionEvidenceId: string },
  citations: PreparedCitation[]
) {
  return citations.map((citation, index) => {
    const base = {
      id: randomUUID(),
      proposalId: "proposalId" in target ? target.proposalId : null,
      revisionEvidenceId: "revisionEvidenceId" in target ? target.revisionEvidenceId : null,
      position: index,
      hunkIndex: citation.hunkIndex,
    }
    if (citation.kind === "internal") {
      return {
        ...base,
        kind: "internal" as const,
        sourceItemId: citation.sourceItemId,
        sourceRevision: citation.sourceRevision,
        externalUrl: null,
        externalLabel: null,
        claimSummary: null,
        stance: citation.stance,
      }
    }
    if (citation.kind === "external") {
      return {
        ...base,
        kind: "external" as const,
        sourceItemId: null,
        sourceRevision: null,
        externalUrl: citation.externalUrl,
        externalLabel: citation.externalLabel,
        claimSummary: citation.claimSummary,
        stance: citation.stance,
      }
    }
    return {
      ...base,
      kind: "inferred" as const,
      sourceItemId: null,
      sourceRevision: null,
      externalUrl: null,
      externalLabel: null,
      claimSummary: citation.claimSummary,
      stance: "unverified" as const,
    }
  })
}

export function persistProposalCitations(
  proposalId: string,
  citations: PreparedCitation[]
): void {
  insertProposalCitations(toCitationRows({ proposalId }, citations))
}

/**
 * Persists prepared edit evidence for a committed document revision.
 * Intended to be called inside an active SQLite transaction.
 */
export function persistRevisionEvidence(input: {
  workspaceId: string
  itemId: string
  revision: string
  proposalId?: string | null
  createdBy: string
  evidence: PreparedEditEvidence
}): string {
  const id = randomUUID()
  insertRevisionEvidence({
    id,
    workspaceId: input.workspaceId,
    itemId: input.itemId,
    revision: input.revision,
    proposalId: input.proposalId ?? null,
    reason: input.evidence.reason,
    assumptions: input.evidence.assumptions,
    verifyPoints: input.evidence.verifyPoints,
    createdBy: input.createdBy,
  })
  insertProposalCitations(toCitationRows({ revisionEvidenceId: id }, input.evidence.citations))
  return id
}

/**
 * Attaches structured edit evidence to an existing committed revision.
 */
export async function attachEvidenceToRevision(
  actor: Actor,
  documentId: string,
  revision: string,
  input: EditEvidenceInput
): Promise<ResolvedEditEvidence> {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireEdit(ctx, item.id)

  const repo = workspaceRepoDir(item.workspace_id)
  const inHistory = await isRevisionInHistory(repo, item.path, revision)
  if (!inHistory) throw new NotFoundError("Revision not found")

  const existing = getRevisionEvidenceRow(item.id, revision)
  if (existing) {
    throw new InvalidInputError("Evidence is already attached to this revision")
  }

  const prepared = await prepareEvidenceForWrite(actor, item.workspace_id, input)
  if (!prepared) {
    throw new InvalidInputError("Evidence must include a reason, assumption, verification point, or citation")
  }

  tx(() => {
    persistRevisionEvidence({
      workspaceId: item.workspace_id,
      itemId: item.id,
      revision,
      createdBy: actor.userId,
      evidence: prepared,
    })
  })

  const resolved = await getRevisionEvidence(actor, item.id, revision)
  if (!resolved) throw new NotFoundError()
  return resolved
}

/**
 * Creates a pending proposal record with ACL-validated structured evidence & citations.
 */
export async function createProposalWithEvidence(
  actor: Actor,
  input: {
    documentId: string
    baseRevision: string
    markdown: string
    title?: string
    evidence?: EditEvidenceInput
  }
): Promise<ResolvedProposalView> {
  const item = getItem(input.documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireEdit(ctx, item.id)

  const repo = workspaceRepoDir(item.workspace_id)
  const baseRevision = input.baseRevision.trim()
  if (!baseRevision || !(await isRevisionInHistory(repo, item.path, baseRevision))) {
    throw new InvalidInputError("Base revision was not found in this document's history")
  }

  const normalizedMarkdown = input.markdown.replace(/\r\n?/g, "\n")
  const prepared = (await prepareEvidenceForWrite(actor, item.workspace_id, input.evidence)) ?? {
    reason: "",
    assumptions: [],
    verifyPoints: [],
    citations: [],
  }

  const proposalId = randomUUID()
  tx(() => {
    insertProposal({
      id: proposalId,
      workspaceId: item.workspace_id,
      itemId: item.id,
      baseRevision,
      proposedContent: normalizedMarkdown,
      proposedHash: hashContent(normalizedMarkdown),
      title: input.title?.trim() || `Proposed update to ${documentTitleFromName(item.name)}`,
      reason: prepared.reason,
      assumptions: prepared.assumptions,
      verifyPoints: prepared.verifyPoints,
      proposerUserId: actor.userId,
      proposerActorType: actor.user.is_agent ? "agent" : "user",
      proposerSource: actor.source,
      proposerTokenId: actor.tokenId ?? null,
    })
    insertProposalCitations(toCitationRows({ proposalId }, prepared.citations))
  })

  return getProposalWithEvidence(actor, proposalId)
}

async function resolveEvidenceRows(
  actor: Actor,
  workspaceId: string,
  meta: {
    id: string
    reason: string
    assumptionsJson: string
    verifyPointsJson: string
    createdAt: string
  },
  rawCitations: ProposalCitationRow[]
): Promise<ResolvedEditEvidence> {
  const ctx = loadAclContext(actor.userId, workspaceId)
  const titles = listDocumentTitles(workspaceId)
  const repo = workspaceRepoDir(workspaceId)

  const assumptions = parseJsonStringArray(meta.assumptionsJson)
  const verifyPoints = parseJsonStringArray(meta.verifyPointsJson)

  const citations: ResolvedCitation[] = []
  let staleSourceCount = 0
  let conflictingSourceCount = 0
  let inferredClaimCount = 0
  let unavailableSourceCount = 0
  let hasSupportingSource = false

  for (const row of rawCitations) {
    if (row.kind === "internal") {
      const sourceItem = row.source_item_id ? ctx.items.get(row.source_item_id) : undefined
      const allowed = Boolean(
        sourceItem && sourceItem.kind === "document" && effectiveView(ctx, sourceItem.id).allowed
      )
      if (!allowed || !sourceItem) {
        // A3 confidentiality: immediately redact all titles, paths, IDs, revisions, excerpts, and staleness
        // whenever ACLs deny view or the document was deleted.
        unavailableSourceCount += 1
        continue
      }

      const doc = getDocument(sourceItem.id)
      const citedRevision = row.source_revision ?? ""
      const currentRevision = doc?.current_revision ?? null
      const stale = Boolean(currentRevision && citedRevision && currentRevision !== citedRevision)
      const status: "current" | "stale" | "conflicting" =
        row.stance === "conflicting" ? "conflicting" : stale ? "stale" : "current"

      if (stale) staleSourceCount += 1
      if (status === "conflicting") conflictingSourceCount += 1
      if (status !== "conflicting") hasSupportingSource = true

      const citedContent = citedRevision ? await showFile(repo, citedRevision, sourceItem.path) : null
      const liveTitle = titles.get(sourceItem.id) || documentTitleFromName(sourceItem.name)

      citations.push({
        id: row.id,
        kind: "internal",
        sourceItemId: sourceItem.id,
        title: liveTitle,
        path: sourceItem.path,
        citedRevision,
        currentRevision,
        stale,
        status,
        excerpt: buildLiveExcerpt(citedContent),
        hunkIndex: row.hunk_index,
      })
    } else if (row.kind === "external") {
      const url = row.external_url ?? ""
      const status: "current" | "conflicting" | "unverified" =
        row.stance === "conflicting"
          ? "conflicting"
          : row.stance === "unverified"
            ? "unverified"
            : "current"
      if (status === "conflicting") conflictingSourceCount += 1
      if (status === "current") hasSupportingSource = true

      citations.push({
        id: row.id,
        kind: "external",
        url,
        label: row.external_label || url,
        summary: row.claim_summary,
        status,
        hunkIndex: row.hunk_index,
      })
    } else {
      inferredClaimCount += 1
      citations.push({
        id: row.id,
        kind: "inferred",
        badgeLabel: "Inferred · verify",
        summary: row.claim_summary ?? "Agent inference without a cited source",
        status: "unverified",
        hunkIndex: row.hunk_index,
      })
    }
  }

  const hasUnsupportedClaims = inferredClaimCount > 0 || !hasSupportingSource
  const flags: EvidenceFlags = {
    hasStaleSources: staleSourceCount > 0,
    staleSourceCount,
    hasConflictingSources: conflictingSourceCount > 0,
    conflictingSourceCount,
    hasInferredClaims: inferredClaimCount > 0,
    inferredClaimCount,
    hasUnsupportedClaims,
    hasUnavailableSources: unavailableSourceCount > 0,
    unavailableSourceCount,
    requiresExplicitVerification:
      staleSourceCount > 0 ||
      conflictingSourceCount > 0 ||
      inferredClaimCount > 0 ||
      unavailableSourceCount > 0 ||
      !hasSupportingSource,
  }

  return {
    id: meta.id,
    reason: meta.reason,
    assumptions,
    verifyPoints,
    citations,
    flags,
    createdAt: meta.createdAt,
  }
}

/**
 * Resolves ACL-filtered edit evidence for a committed document revision.
 * Throws NotFoundError if the viewer cannot view the target document.
 */
export async function getRevisionEvidence(
  actor: Actor,
  documentId: string,
  revision: string
): Promise<ResolvedEditEvidence | null> {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireView(ctx, item.id)

  const row = getRevisionEvidenceRow(item.id, revision)
  if (!row) return null
  const rawCitations = listCitationsByRevisionEvidence(row.id)
  return resolveEvidenceRows(
    actor,
    item.workspace_id,
    {
      id: row.id,
      reason: row.reason,
      assumptionsJson: row.assumptions_json,
      verifyPointsJson: row.verify_points_json,
      createdAt: row.created_at,
    },
    rawCitations
  )
}

/**
 * Batch-resolves ACL-filtered revision evidence for a document's history panel.
 */
export async function listDocumentRevisionEvidence(
  actor: Actor,
  documentId: string
): Promise<Map<string, ResolvedEditEvidence>> {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireView(ctx, item.id)

  const rows = listRevisionEvidenceForItem(item.id)
  const result = new Map<string, ResolvedEditEvidence>()
  for (const row of rows) {
    const rawCitations = listCitationsByRevisionEvidence(row.id)
    const resolved = await resolveEvidenceRows(
      actor,
      item.workspace_id,
      {
        id: row.id,
        reason: row.reason,
        assumptionsJson: row.assumptions_json,
        verifyPointsJson: row.verify_points_json,
        createdAt: row.created_at,
      },
      rawCitations
    )
    result.set(row.revision, resolved)
  }
  return result
}

/**
 * Resolves a proposal and its ACL-filtered edit evidence for the current viewer.
 * Enforces A3: hidden target documents and absent proposals both throw NotFoundError.
 */
export async function getProposalWithEvidence(
  actor: Actor,
  proposalId: string
): Promise<ResolvedProposalView> {
  const proposal = getProposal(proposalId)
  if (!proposal) throw new NotFoundError()
  const item = getItem(proposal.item_id)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, proposal.workspace_id)
  requireView(ctx, item.id)

  const rawCitations = listCitationsByProposal(proposal.id)
  const evidence = await resolveEvidenceRows(
    actor,
    proposal.workspace_id,
    {
      id: proposal.id,
      reason: proposal.reason,
      assumptionsJson: proposal.assumptions_json,
      verifyPointsJson: proposal.verify_points_json,
      createdAt: proposal.created_at,
    },
    rawCitations
  )

  const doc = getDocument(item.id)
  const currentRevision = doc?.current_revision ?? null
  const baseStale = Boolean(currentRevision && currentRevision !== proposal.base_revision)

  return {
    id: proposal.id,
    workspaceId: proposal.workspace_id,
    itemId: proposal.item_id,
    baseRevision: proposal.base_revision,
    currentRevision,
    baseStale,
    status: proposal.status,
    title: proposal.title,
    proposedContent: proposal.proposed_content,
    proposedHash: proposal.proposed_hash,
    proposerUserId: proposal.proposer_user_id,
    proposerActorType: proposal.proposer_actor_type,
    proposerSource: proposal.proposer_source,
    proposerTokenId: proposal.proposer_token_id,
    reviewerUserId: proposal.reviewer_user_id,
    decisionNote: proposal.decision_note,
    decidedAt: proposal.decided_at,
    publishedRevision: proposal.published_revision,
    createdAt: proposal.created_at,
    updatedAt: proposal.updated_at,
    evidence,
  }
}
