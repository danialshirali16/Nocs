import { getDb, nowIso } from "@/server/db/client"
import { all, one } from "@/server/db/repos/query"

export type ProposalStatus =
  | "pending"
  | "approved"
  | "declined"
  | "changes_requested"
  | "superseded"

export type ProposalRow = {
  id: string
  workspace_id: string
  item_id: string
  base_revision: string
  proposed_content: string
  proposed_hash: string
  status: ProposalStatus
  title: string
  reason: string
  assumptions_json: string
  verify_points_json: string
  proposer_user_id: string
  proposer_actor_type: string
  proposer_source: string
  proposer_token_id: string | null
  reviewer_user_id: string | null
  decision_note: string | null
  decided_at: string | null
  published_revision: string | null
  restore_of: string | null
  verification_acknowledged_at: string | null
  created_at: string
  updated_at: string
}

export type RevisionEvidenceRow = {
  id: string
  workspace_id: string
  item_id: string
  revision: string
  proposal_id: string | null
  reason: string
  assumptions_json: string
  verify_points_json: string
  created_by: string
  created_at: string
}

export type ProposalCitationKind = "internal" | "external" | "inferred"
export type ProposalCitationStance = "supports" | "conflicting" | "unverified"

export type ProposalCitationRow = {
  id: string
  proposal_id: string | null
  revision_evidence_id: string | null
  position: number
  kind: ProposalCitationKind
  source_item_id: string | null
  source_revision: string | null
  external_url: string | null
  external_label: string | null
  claim_summary: string | null
  stance: ProposalCitationStance
  hunk_index: number | null
  created_at: string
}

export function insertProposal(input: {
  id: string
  workspaceId: string
  itemId: string
  baseRevision: string
  proposedContent: string
  proposedHash: string
  title: string
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  proposerUserId: string
  proposerActorType: string
  proposerSource: string
  proposerTokenId: string | null
  restoreOf?: string | null
}): void {
  const at = nowIso()
  getDb()
    .prepare(
      `INSERT INTO proposals (
         id, workspace_id, item_id, base_revision, proposed_content, proposed_hash,
         status, title, reason, assumptions_json, verify_points_json,
         proposer_user_id, proposer_actor_type, proposer_source, proposer_token_id,
         restore_of, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.workspaceId,
      input.itemId,
      input.baseRevision,
      input.proposedContent,
      input.proposedHash,
      input.title,
      input.reason,
      JSON.stringify(input.assumptions),
      JSON.stringify(input.verifyPoints),
      input.proposerUserId,
      input.proposerActorType,
      input.proposerSource,
      input.proposerTokenId,
      input.restoreOf ?? null,
      at,
      at
    )
}

export function listWorkspaceProposals(
  workspaceId: string,
  status?: ProposalStatus
): ProposalRow[] {
  if (status) {
    return all<ProposalRow>(
      "SELECT * FROM proposals WHERE workspace_id = ? AND status = ? ORDER BY created_at DESC",
      workspaceId,
      status
    )
  }
  return all<ProposalRow>(
    "SELECT * FROM proposals WHERE workspace_id = ? ORDER BY created_at DESC",
    workspaceId
  )
}

export function updateProposalDecision(
  id: string,
  input: {
    status: ProposalStatus
    reviewerUserId: string
    decisionNote?: string | null
    publishedRevision?: string | null
    verificationAcknowledgedAt?: string | null
  }
): void {
  const at = nowIso()
  getDb()
    .prepare(
      `UPDATE proposals
       SET status = ?,
           reviewer_user_id = ?,
           decision_note = ?,
           decided_at = ?,
           published_revision = COALESCE(?, published_revision),
           verification_acknowledged_at = COALESCE(?, verification_acknowledged_at),
           updated_at = ?
       WHERE id = ?`
    )
    .run(
      input.status,
      input.reviewerUserId,
      input.decisionNote ?? null,
      at,
      input.publishedRevision ?? null,
      input.verificationAcknowledgedAt ?? null,
      at,
      id
    )
}

export function getProposal(id: string): ProposalRow | undefined {
  return one<ProposalRow>("SELECT * FROM proposals WHERE id = ?", id)
}

export function listItemProposals(itemId: string, status?: ProposalStatus): ProposalRow[] {
  if (status) {
    return all<ProposalRow>(
      "SELECT * FROM proposals WHERE item_id = ? AND status = ? ORDER BY created_at DESC",
      itemId,
      status
    )
  }
  return all<ProposalRow>(
    "SELECT * FROM proposals WHERE item_id = ? ORDER BY created_at DESC",
    itemId
  )
}

export function insertRevisionEvidence(input: {
  id: string
  workspaceId: string
  itemId: string
  revision: string
  proposalId?: string | null
  reason: string
  assumptions: string[]
  verifyPoints: string[]
  createdBy: string
}): void {
  getDb()
    .prepare(
      `INSERT INTO revision_evidence (
         id, workspace_id, item_id, revision, proposal_id,
         reason, assumptions_json, verify_points_json, created_by, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.id,
      input.workspaceId,
      input.itemId,
      input.revision,
      input.proposalId ?? null,
      input.reason,
      JSON.stringify(input.assumptions),
      JSON.stringify(input.verifyPoints),
      input.createdBy,
      nowIso()
    )
}

export function getRevisionEvidenceRow(
  itemId: string,
  revision: string
): RevisionEvidenceRow | undefined {
  return one<RevisionEvidenceRow>(
    "SELECT * FROM revision_evidence WHERE item_id = ? AND revision = ?",
    itemId,
    revision
  )
}

export function listRevisionEvidenceForItem(itemId: string): RevisionEvidenceRow[] {
  return all<RevisionEvidenceRow>(
    "SELECT * FROM revision_evidence WHERE item_id = ? ORDER BY created_at DESC",
    itemId
  )
}

export function insertProposalCitations(
  rows: Array<{
    id: string
    proposalId?: string | null
    revisionEvidenceId?: string | null
    position: number
    kind: ProposalCitationKind
    sourceItemId?: string | null
    sourceRevision?: string | null
    externalUrl?: string | null
    externalLabel?: string | null
    claimSummary?: string | null
    stance: ProposalCitationStance
    hunkIndex?: number | null
  }>
): void {
  if (rows.length === 0) return
  const stmt = getDb().prepare(
    `INSERT INTO proposal_citations (
       id, proposal_id, revision_evidence_id, position, kind,
       source_item_id, source_revision, external_url, external_label,
       claim_summary, stance, hunk_index, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
  const at = nowIso()
  for (const row of rows) {
    stmt.run(
      row.id,
      row.proposalId ?? null,
      row.revisionEvidenceId ?? null,
      row.position,
      row.kind,
      row.sourceItemId ?? null,
      row.sourceRevision ?? null,
      row.externalUrl ?? null,
      row.externalLabel ?? null,
      row.claimSummary ?? null,
      row.stance,
      row.hunkIndex ?? null,
      at
    )
  }
}

export function listCitationsByProposal(proposalId: string): ProposalCitationRow[] {
  return all<ProposalCitationRow>(
    "SELECT * FROM proposal_citations WHERE proposal_id = ? ORDER BY position ASC",
    proposalId
  )
}

export function listCitationsByRevisionEvidence(
  revisionEvidenceId: string
): ProposalCitationRow[] {
  return all<ProposalCitationRow>(
    "SELECT * FROM proposal_citations WHERE revision_evidence_id = ? ORDER BY position ASC",
    revisionEvidenceId
  )
}
