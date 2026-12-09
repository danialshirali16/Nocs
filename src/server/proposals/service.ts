import { randomUUID } from "node:crypto"

import { withKeyLock } from "@/lib/mutex"
import type { Actor } from "@/server/auth/actor"
import {
  canApproveProposals,
  effectiveView,
  loadAclContext,
  requireView,
} from "@/server/acl/resolve"
import { workspaceRepoDir } from "@/server/config"
import { nowIso, tx } from "@/server/db/client"
import {
  getItem,
  getProposal,
  getUserById,
  insertAudit,
  insertProposalCitations,
  insertRevisionEvidence,
  listCitationsByProposal,
  listItemProposals,
  listWorkspaceProposals,
  touchItem,
  updateProposalDecision,
  upsertDocument,
  type ProposalStatus,
} from "@/server/db/repo"
import {
  authorFor,
  commitFile,
  lastTouchRevision,
} from "@/server/documents/git"
import { documentTitleFromName, titleFromMarkdown } from "@/server/documents/paths"
import {
  getProposalWithEvidence,
  type ResolvedProposalView,
} from "@/server/evidence/service"
import {
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
} from "@/server/errors"
import { updateSearchIndex } from "@/server/search/index"

function copyProposalEvidenceToRevision(input: {
  workspaceId: string
  itemId: string
  revision: string
  proposalId: string
  reason: string
  assumptionsJson: string
  verifyPointsJson: string
  createdBy: string
}): void {
  const evidenceId = randomUUID()
  let assumptions: string[] = []
  let verifyPoints: string[] = []
  try {
    const parsedAssumptions = JSON.parse(input.assumptionsJson) as unknown
    if (Array.isArray(parsedAssumptions)) {
      assumptions = parsedAssumptions.filter((v): v is string => typeof v === "string")
    }
  } catch {
    assumptions = []
  }
  try {
    const parsedVerify = JSON.parse(input.verifyPointsJson) as unknown
    if (Array.isArray(parsedVerify)) {
      verifyPoints = parsedVerify.filter((v): v is string => typeof v === "string")
    }
  } catch {
    verifyPoints = []
  }

  insertRevisionEvidence({
    id: evidenceId,
    workspaceId: input.workspaceId,
    itemId: input.itemId,
    revision: input.revision,
    proposalId: input.proposalId,
    reason: input.reason,
    assumptions,
    verifyPoints,
    createdBy: input.createdBy,
  })

  const sourceCitations = listCitationsByProposal(input.proposalId)
  if (sourceCitations.length > 0) {
    insertProposalCitations(
      sourceCitations.map((row) => ({
        id: randomUUID(),
        proposalId: null,
        revisionEvidenceId: evidenceId,
        position: row.position,
        kind: row.kind,
        sourceItemId: row.source_item_id,
        sourceRevision: row.source_revision,
        externalUrl: row.external_url,
        externalLabel: row.external_label,
        claimSummary: row.claim_summary,
        stance: row.stance,
        hunkIndex: row.hunk_index,
      }))
    )
  }
}

/**
 * Approves and atomically publishes a pending proposal under withKeyLock(workspaceId).
 * Enforces:
 * - Independent human reviewer (never an agent, never self-approval)
 * - Authorized approver (workspace admin or manage_access on item)
 * - Evidence verification gate (blocks conflicting citations; requires explicit acknowledgment for stale/inferred/unavailable sources)
 * - Live baseRevision freshness check against Git lastTouchRevision (blocks stale publication)
 * - Git commit attribution preserving proposer authorship plus Nocs-Proposal and Nocs-Approver trailers
 */
export type PublishProposalResult = {
  proposalId: string
  revision: string
  status: "approved"
}

export async function publishProposal(
  actor: Actor,
  proposalId: string,
  options?: {
    decisionNote?: string
    acknowledgeVerification?: boolean
  }
): Promise<PublishProposalResult> {
  const initial = getProposal(proposalId)
  if (!initial) throw new NotFoundError()
  const item = getItem(initial.item_id)
  if (!item || item.kind !== "document") throw new NotFoundError()

  const ctx = loadAclContext(actor.userId, initial.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) throw new NotFoundError()

  if (actor.user.is_agent) {
    throw new ForbiddenError("Only an independent human reviewer can approve and publish proposals")
  }
  if (!canApproveProposals(ctx, item.id, false)) {
    throw new ForbiddenError("You do not have permission to approve proposals on this document")
  }
  if (initial.proposer_user_id === actor.userId) {
    throw new ForbiddenError(
      "An independent human reviewer must approve this proposal; you cannot approve your own proposal"
    )
  }
  if (initial.status !== "pending") {
    throw new InvalidInputError(`Proposal cannot be published because its status is '${initial.status}'`)
  }

  // Evaluate ACL-filtered evidence gate before acquiring the write lock.
  const resolved = await getProposalWithEvidence(actor, initial.id)
  const { flags } = resolved.evidence
  if (flags.hasConflictingSources) {
    throw new InvalidInputError(
      "Cannot publish while a cited source conflicts with this proposal; decline or request changes instead"
    )
  }
  if (
    (flags.hasStaleSources || flags.hasInferredClaims || flags.hasUnavailableSources) &&
    !options?.acknowledgeVerification
  ) {
    throw new InvalidInputError(
      "Explicit reviewer verification acknowledgment is required before publishing stale, inferred, or unavailable sources"
    )
  }

  return withKeyLock(initial.workspace_id, async () => {
    const proposal = getProposal(proposalId)
    if (!proposal || proposal.status !== "pending") {
      throw new InvalidInputError("Proposal is no longer pending")
    }
    const targetItem = getItem(proposal.item_id)
    if (!targetItem || targetItem.kind !== "document") throw new NotFoundError()

    const repo = workspaceRepoDir(proposal.workspace_id)
    const current = (await lastTouchRevision(repo, targetItem.path)) ?? ""
    if (current !== proposal.base_revision) {
      throw new ConflictError(current || "unversioned")
    }

    const proposerUser = getUserById(proposal.proposer_user_id)
    const authorName = proposerUser?.name ?? "Unknown author"
    const authorId = proposerUser?.id ?? proposal.proposer_user_id
    const requestId = randomUUID().replace(/-/g, "").slice(0, 32)

    const gitTrailers: Record<string, string> = {
      Document: targetItem.id,
      Actor: authorId,
      "Actor-Type": proposal.proposer_actor_type,
      Source: proposal.proposer_source,
      Proposal: proposal.id,
      Approver: actor.userId,
      "Approver-Name": actor.user.name,
      Request: requestId,
      "Content-SHA256": proposal.proposed_hash,
      Base: proposal.base_revision,
    }
    if (proposal.proposer_token_id) gitTrailers.Token = proposal.proposer_token_id
    if (proposal.restore_of) gitTrailers["Restore-Of"] = proposal.restore_of

    const subject = proposal.restore_of
      ? `Restore ${proposal.restore_of.slice(0, 8)} of ${targetItem.path}`
      : `Update ${targetItem.path}`

    const revision = await commitFile(repo, {
      relativePath: targetItem.path,
      content: proposal.proposed_content,
      subject,
      author: authorFor(authorName, authorId),
      trailers: gitTrailers,
    })

    const acknowledgedAt = options?.acknowledgeVerification ? nowIso() : null
    tx(() => {
      upsertDocument({
        itemId: targetItem.id,
        contentHash: proposal.proposed_hash,
        revision,
        size: Buffer.byteLength(proposal.proposed_content, "utf8"),
      })
      touchItem(targetItem.id)
      updateSearchIndex({
        itemId: targetItem.id,
        workspaceId: targetItem.workspace_id,
        title: titleFromMarkdown(proposal.proposed_content, documentTitleFromName(targetItem.name)),
        content: proposal.proposed_content,
      })
      updateProposalDecision(proposal.id, {
        status: "approved",
        reviewerUserId: actor.userId,
        decisionNote: options?.decisionNote?.trim() || null,
        publishedRevision: revision,
        verificationAcknowledgedAt: acknowledgedAt,
      })
      copyProposalEvidenceToRevision({
        workspaceId: targetItem.workspace_id,
        itemId: targetItem.id,
        revision,
        proposalId: proposal.id,
        reason: proposal.reason,
        assumptionsJson: proposal.assumptions_json,
        verifyPointsJson: proposal.verify_points_json,
        createdBy: proposal.proposer_user_id,
      })
      insertAudit({
        actorUserId: actor.userId,
        actorType: "user",
        action: "proposal.published",
        targetType: "proposal",
        targetId: proposal.id,
        detail: {
          itemId: targetItem.id,
          revision,
          baseRevision: proposal.base_revision,
          proposerUserId: proposal.proposer_user_id,
          acknowledgedVerification: Boolean(acknowledgedAt),
        },
      })
    })

    return { proposalId: proposal.id, revision, status: "approved" }
  })
}

export function declineProposal(
  actor: Actor,
  proposalId: string,
  decisionNote?: string
): { proposalId: string; status: "declined" } {
  const proposal = getProposal(proposalId)
  if (!proposal) throw new NotFoundError()
  const item = getItem(proposal.item_id)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, proposal.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) throw new NotFoundError()

  if (actor.user.is_agent) {
    throw new ForbiddenError("AI agents cannot decide proposals")
  }
  const isProposer = proposal.proposer_user_id === actor.userId
  if (!isProposer && !canApproveProposals(ctx, item.id, false)) {
    throw new ForbiddenError("You do not have permission to decline this proposal")
  }
  if (proposal.status !== "pending") {
    throw new InvalidInputError(`Proposal is already '${proposal.status}'`)
  }

  updateProposalDecision(proposal.id, {
    status: "declined",
    reviewerUserId: actor.userId,
    decisionNote: decisionNote?.trim() || null,
  })
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "proposal.declined",
    targetType: "proposal",
    targetId: proposal.id,
    detail: { itemId: item.id, note: decisionNote?.trim() || null },
  })
  return { proposalId: proposal.id, status: "declined" }
}

export function requestChangesOnProposal(
  actor: Actor,
  proposalId: string,
  decisionNote: string
): { proposalId: string; status: "changes_requested" } {
  const proposal = getProposal(proposalId)
  if (!proposal) throw new NotFoundError()
  const item = getItem(proposal.item_id)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, proposal.workspace_id)
  if (!effectiveView(ctx, item.id).allowed) throw new NotFoundError()

  if (actor.user.is_agent) {
    throw new ForbiddenError("AI agents cannot decide proposals")
  }
  if (!canApproveProposals(ctx, item.id, false)) {
    throw new ForbiddenError("You do not have permission to request changes on this proposal")
  }
  if (proposal.status !== "pending") {
    throw new InvalidInputError(`Proposal is already '${proposal.status}'`)
  }
  const trimmed = decisionNote.trim()
  if (!trimmed) {
    throw new InvalidInputError("Provide a short note explaining what changes are needed")
  }

  updateProposalDecision(proposal.id, {
    status: "changes_requested",
    reviewerUserId: actor.userId,
    decisionNote: trimmed,
  })
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "proposal.changes_requested",
    targetType: "proposal",
    targetId: proposal.id,
    detail: { itemId: item.id, note: trimmed },
  })
  return { proposalId: proposal.id, status: "changes_requested" }
}

export async function listProposalsForDocument(
  actor: Actor,
  documentId: string,
  status?: ProposalStatus
): Promise<ResolvedProposalView[]> {
  const item = getItem(documentId)
  if (!item || item.kind !== "document") throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireView(ctx, item.id)

  const rows = listItemProposals(item.id, status)
  const result: ResolvedProposalView[] = []
  for (const row of rows) {
    result.push(await getProposalWithEvidence(actor, row.id))
  }
  return result
}

export async function listProposalsForWorkspace(
  actor: Actor,
  workspaceId: string,
  status?: ProposalStatus
): Promise<ResolvedProposalView[]> {
  const ctx = loadAclContext(actor.userId, workspaceId)
  const rows = listWorkspaceProposals(workspaceId, status)
  const result: ResolvedProposalView[] = []
  for (const row of rows) {
    // A3: never expose proposals targeting restricted documents.
    if (!effectiveView(ctx, row.item_id).allowed) continue
    result.push(await getProposalWithEvidence(actor, row.id))
  }
  return result
}
