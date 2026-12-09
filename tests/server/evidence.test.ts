import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"

import { getDb } from "@/server/db/client"
import { insertAclEntry, listCitationsByProposal, listCitationsByRevisionEvidence } from "@/server/db/repo"
import { readDocument, updateDocument } from "@/server/documents/service"
import {
  attachEvidenceToRevision,
  createProposalWithEvidence,
  getProposalWithEvidence,
  getRevisionEvidence,
  listDocumentRevisionEvidence,
} from "@/server/evidence/service"
import { InvalidInputError, NotFoundError } from "@/server/errors"
import { agentActor, demoActor, demoItem, seedDemoData } from "./fixtures"

beforeEach(() => {
  seedDemoData()
})

describe("T13 ACL-filtered structured edit evidence & citations", () => {
  it("stores internal citations strictly as (source_item_id, source_revision) with zero cached metadata", async () => {
    const admin = demoActor("admin@nocs.local")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const onboarding = demoItem("handbook/onboarding.md")

    const q4Doc = await readDocument(admin, q4.id)
    const onboardingDoc = await readDocument(admin, onboarding.id)

    const updated = await updateDocument(admin, {
      documentId: q4.id,
      baseRevision: q4Doc.revision ?? "",
      markdown: `${q4Doc.content}\n- Verified onboarding checklist link.\n`,
      evidence: {
        reason: "Align Q4 release checklist with current onboarding steps.",
        assumptions: ["Onboarding checklist remains the canonical first-day guide."],
        verifyPoints: ["Confirm all onboarding steps match Q4 rollout."],
        citations: [
          {
            kind: "internal",
            sourceItemId: onboarding.id,
            sourceRevision: onboardingDoc.revision ?? undefined,
          },
          {
            kind: "external",
            url: "https://status.example.com/releases/q4",
            label: "Q4 Release Tracker",
            summary: "Tracks launch sign-off.",
          },
          {
            kind: "inferred",
            summary: "Assumed zero extra staging soak time based on Q3 precedent.",
          },
        ],
      },
    })

    const resolved = await getRevisionEvidence(admin, q4.id, updated.revision)
    expect(resolved).not.toBeNull()
    expect(resolved!.reason).toBe("Align Q4 release checklist with current onboarding steps.")
    expect(resolved!.assumptions).toEqual([
      "Onboarding checklist remains the canonical first-day guide.",
    ])
    expect(resolved!.verifyPoints).toEqual(["Confirm all onboarding steps match Q4 rollout."])
    expect(resolved!.citations).toHaveLength(3)

    // Verify raw SQLite row stores ONLY (source_item_id, source_revision) for internal citations.
    const rawRows = listCitationsByRevisionEvidence(resolved!.id)
    const internalRow = rawRows.find((row) => row.kind === "internal")
    expect(internalRow).toBeDefined()
    expect(internalRow?.source_item_id).toBe(onboarding.id)
    expect(internalRow?.source_revision).toBe(onboardingDoc.revision)
    expect(internalRow?.external_url).toBeNull()
    expect(internalRow?.external_label).toBeNull()
    expect(internalRow?.claim_summary).toBeNull()

    // SQLite CHECK constraint must reject caching claim_summary/external_label on an internal citation.
    expect(() =>
      getDb()
        .prepare(
          `INSERT INTO proposal_citations (
             id, proposal_id, revision_evidence_id, position, kind,
             source_item_id, source_revision, external_url, external_label,
             claim_summary, stance, hunk_index, created_at
           ) VALUES (?, NULL, ?, 99, 'internal', ?, ?, NULL, 'Cached Title', 'Cached Excerpt', 'supports', NULL, ?)`
        )
        .run(
          randomUUID(),
          resolved!.id,
          onboarding.id,
          onboardingDoc.revision ?? "abc1234",
          new Date().toISOString()
        )
    ).toThrow()

    // Inferred claim is explicitly labeled and flagged.
    const inferred = resolved!.citations.find((c) => c.kind === "inferred")
    expect(inferred).toMatchObject({
      kind: "inferred",
      badgeLabel: "Inferred · verify",
      status: "unverified",
    })
    expect(resolved!.flags.hasInferredClaims).toBe(true)
    expect(resolved!.flags.inferredClaimCount).toBe(1)
    expect(resolved!.flags.requiresExplicitVerification).toBe(true)
  })

  it("enforces A3 confidentiality at write time and read time, including live ACL revocation", async () => {
    const admin = demoActor("admin@nocs.local")
    const hr = demoActor("hr@nocs.local")
    const editor = demoActor("editor@nocs.local")
    const agent = agentActor()
    const q4 = demoItem("release notes/2026-q4-release.md")
    const onboarding = demoItem("handbook/onboarding.md")
    const salaryBands = demoItem("hr/salary-bands.md")

    const q4Doc = await readDocument(admin, q4.id)
    const onboardingDoc = await readDocument(admin, onboarding.id)
    const salaryDoc = await readDocument(admin, salaryBands.id)

    // Write-time A3: editor/agent cannot cite a restricted document (identical NotFoundError to absent UUID).
    await expect(
      createProposalWithEvidence(editor, {
        documentId: q4.id,
        baseRevision: q4Doc.revision ?? "",
        markdown: `${q4Doc.content}\n- Probe.\n`,
        evidence: {
          citations: [{ kind: "internal", sourceItemId: salaryBands.id }],
        },
      })
    ).rejects.toThrow(NotFoundError)

    await expect(
      createProposalWithEvidence(agent, {
        documentId: q4.id,
        baseRevision: q4Doc.revision ?? "",
        markdown: `${q4Doc.content}\n- Probe absent.\n`,
        evidence: {
          citations: [{ kind: "internal", sourceItemId: randomUUID() }],
        },
      })
    ).rejects.toThrow(NotFoundError)

    // Non-http(s) external citation URL is rejected.
    await expect(
      createProposalWithEvidence(editor, {
        documentId: q4.id,
        baseRevision: q4Doc.revision ?? "",
        markdown: `${q4Doc.content}\n- Bad link.\n`,
        evidence: {
          citations: [{ kind: "external", url: "javascript:alert(1)" }],
        },
      })
    ).rejects.toThrow(InvalidInputError)

    // Admin creates a proposal citing BOTH an accessible doc (onboarding) and a restricted doc (salary-bands).
    const proposal = await createProposalWithEvidence(admin, {
      documentId: q4.id,
      baseRevision: q4Doc.revision ?? "",
      markdown: `${q4Doc.content}\n- Updated compensation & onboarding note.\n`,
      title: "Update Q4 rollout guidance",
      evidence: {
        reason: "Cross-checked against onboarding and HR compensation policy.",
        citations: [
          {
            kind: "internal",
            sourceItemId: onboarding.id,
            sourceRevision: onboardingDoc.revision ?? undefined,
          },
          {
            kind: "internal",
            sourceItemId: salaryBands.id,
            sourceRevision: salaryDoc.revision ?? undefined,
          },
        ],
      },
    })

    // Admin sees both citations with live resolved metadata.
    expect(proposal.evidence.citations).toHaveLength(2)
    expect(proposal.evidence.flags.unavailableSourceCount).toBe(0)
    expect(listCitationsByProposal(proposal.id)).toHaveLength(2)

    // Editor (who cannot view HR/) sees ONLY Onboarding; zero HR title, path, ID, revision, or excerpt leaks!
    const editorView = await getProposalWithEvidence(editor, proposal.id)
    expect(editorView.evidence.citations).toHaveLength(1)
    expect(editorView.evidence.citations[0]).toMatchObject({
      kind: "internal",
      sourceItemId: onboarding.id,
      title: "Onboarding",
      stale: false,
      status: "current",
    })
    const serialized = JSON.stringify(editorView)
    expect(serialized).not.toContain(salaryBands.id)
    expect(serialized).not.toContain("salary-bands")
    expect(serialized).not.toContain("Salary")
    expect(serialized).not.toContain(salaryDoc.revision ?? "IMPOSSIBLE")
    expect(editorView.evidence.flags.hasUnavailableSources).toBe(true)
    expect(editorView.evidence.flags.unavailableSourceCount).toBe(1)

    // Updating the restricted HR doc MUST NOT leak staleness to editor!
    insertAclEntry({
      id: randomUUID(),
      itemId: salaryBands.id,
      principalType: "user",
      principalId: hr.userId,
      capability: "edit",
      effect: "allow",
      createdBy: admin.userId,
    })
    await updateDocument(hr, {
      documentId: salaryBands.id,
      baseRevision: salaryDoc.revision ?? "",
      markdown: `${salaryDoc.content}\n- Confidential band adjustment.\n`,
    })
    const editorAfterHrUpdate = await getProposalWithEvidence(editor, proposal.id)
    expect(editorAfterHrUpdate.evidence.flags.hasStaleSources).toBe(false)
    expect(editorAfterHrUpdate.evidence.flags.staleSourceCount).toBe(0)

    // Admin DOES see the HR citation flagged as stale now!
    const adminAfterHrUpdate = await getProposalWithEvidence(admin, proposal.id)
    const hrCitation = adminAfterHrUpdate.evidence.citations.find(
      (c) => c.kind === "internal" && c.sourceItemId === salaryBands.id
    )
    expect(hrCitation).toMatchObject({
      kind: "internal",
      stale: true,
      status: "stale",
    })
    expect(adminAfterHrUpdate.evidence.flags.hasStaleSources).toBe(true)
    expect(adminAfterHrUpdate.evidence.flags.staleSourceCount).toBe(1)

    // Live ACL revocation: deny view on Onboarding for editor -> immediately redacted on next read!
    insertAclEntry({
      id: randomUUID(),
      itemId: onboarding.id,
      principalType: "user",
      principalId: editor.userId,
      capability: "view",
      effect: "deny",
      createdBy: admin.userId,
    })
    const editorAfterRevoke = await getProposalWithEvidence(editor, proposal.id)
    expect(editorAfterRevoke.evidence.citations).toHaveLength(0)
    expect(editorAfterRevoke.evidence.flags.unavailableSourceCount).toBe(2)
    expect(JSON.stringify(editorAfterRevoke)).not.toContain("Onboarding")
  })

  it("automatically flags stale internal sources, conflicting stances, and attaches evidence to revisions", async () => {
    const admin = demoActor("admin@nocs.local")
    const editor = demoActor("editor@nocs.local")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const onboarding = demoItem("handbook/onboarding.md")

    const q4Doc = await readDocument(admin, q4.id)
    const onboardingDoc = await readDocument(admin, onboarding.id)

    // Attach evidence directly to an existing revision with a conflicting internal source + inferred claim.
    const attached = await attachEvidenceToRevision(editor, q4.id, q4Doc.revision ?? "", {
      reason: "Documented known discrepancy with onboarding guide.",
      citations: [
        {
          kind: "internal",
          sourceItemId: onboarding.id,
          sourceRevision: onboardingDoc.revision ?? undefined,
          stance: "conflicting",
          hunkIndex: 0,
        },
      ],
    })
    expect(attached.flags.hasConflictingSources).toBe(true)
    expect(attached.flags.conflictingSourceCount).toBe(1)
    expect(attached.flags.hasStaleSources).toBe(false)
    expect(attached.citations[0]).toMatchObject({
      kind: "internal",
      status: "conflicting",
      stale: false,
      hunkIndex: 0,
    })

    // Advance onboarding's current_revision -> stale flag triggers automatically on next read.
    await updateDocument(admin, {
      documentId: onboarding.id,
      baseRevision: onboardingDoc.revision ?? "",
      markdown: `${onboardingDoc.content}\n- Updated step 4.\n`,
    })

    const map = await listDocumentRevisionEvidence(editor, q4.id)
    const reloaded = map.get(q4Doc.revision ?? "")
    expect(reloaded).toBeDefined()
    expect(reloaded!.flags.hasStaleSources).toBe(true)
    expect(reloaded!.flags.staleSourceCount).toBe(1)
    expect(reloaded!.flags.hasConflictingSources).toBe(true)
    expect(reloaded!.citations[0]).toMatchObject({
      kind: "internal",
      stale: true,
      status: "conflicting",
      citedRevision: onboardingDoc.revision,
    })
  })
})
