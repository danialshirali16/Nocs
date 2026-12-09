import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"

import { Client } from "@modelcontextprotocol/client"
import { InMemoryTransport } from "@modelcontextprotocol/server"
import { beforeEach, describe, expect, it } from "vitest"

import { setApprovalPolicy, setInheritance } from "@/server/acl/manage"
import { loadAclContext, resolveApprovalPolicy } from "@/server/acl/resolve"
import { workspaceRepoDir } from "@/server/config"
import { getProposal, insertAclEntry } from "@/server/db/repo"
import {
  documentHistory,
  readDocument,
  restoreDocument,
  searchDocuments,
  updateDocument,
} from "@/server/documents/service"
import { getRevisionEvidence } from "@/server/evidence/service"
import { ConflictError, ForbiddenError, InvalidInputError, NotFoundError } from "@/server/errors"
import { buildMcpServer } from "@/server/mcp/server"
import {
  declineProposal,
  listProposalsForDocument,
  listProposalsForWorkspace,
  publishProposal,
  requestChangesOnProposal,
} from "@/server/proposals/service"
import { agentActor, demoActor, demoItem, demoUser, demoWorkspace, seedDemoData } from "./fixtures"

async function connectMcpForAgent() {
  const user = demoUser("agent.atlas@nocs.local")
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const server = buildMcpServer({
    token: "test-token",
    clientId: user.id,
    scopes: ["read", "write"],
    extra: {
      userId: user.id,
      tokenId: "test-mcp-token",
      scopes: "read,write",
    },
  })
  const client = new Client({ name: "nocs-proposal-test", version: "1.0.0" })
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  return {
    client,
    async close() {
      await client.close()
      await server.close()
    },
  }
}

function canonicalDiskContent(relPath: string): string {
  const ws = demoWorkspace()
  return readFileSync(path.join(workspaceRepoDir(ws.id), relPath), "utf8")
}

beforeEach(() => {
  seedDemoData()
})

describe("T14 proposal-only approval policies for protected files & folders", () => {
  it("keeps direct writes on unprotected draft folders and inherits folder approval policies even when inherit_acl=0", async () => {
    const admin = demoActor("admin@nocs.local")
    const editor = demoActor("editor@nocs.local")
    const author = demoActor("author@nocs.local")
    const agent = agentActor()
    const releaseFolder = demoItem("release notes")
    const q4 = demoItem("release notes/2026-q4-release.md")

    // Unprotected draft folder publishes directly (web and MCP).
    const before = await readDocument(author, q4.id)
    const direct = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: before.revision ?? "",
      markdown: `${before.content}\n- Direct draft edit.\n`,
    })
    expect(direct.status).toBe("published")
    expect(direct.proposalId).toBeUndefined()
    expect(direct.revision).not.toBe(before.revision)

    const mcp = await connectMcpForAgent()
    try {
      const directMcp = await mcp.client.callTool({
        name: "update_document",
        arguments: {
          documentId: q4.id,
          baseRevision: direct.revision,
          markdown: `${before.content}\n- Direct draft edit.\n- Direct MCP draft edit.\n`,
        },
      })
      expect(directMcp.isError).toBeFalsy()
      const structured = directMcp.structuredContent as {
        status: string
        revision: string
        proposalId?: string
      }
      expect(structured.status).toBe("published")
      expect(structured.revision).not.toBe(direct.revision)
      expect(structured.proposalId).toBeUndefined()
    } finally {
      await mcp.close()
    }

    // Non-managers and AI agents cannot toggle approval policies.
    expect(() => setApprovalPolicy(author, releaseFolder.id, true)).toThrow(ForbiddenError)
    expect(() => setApprovalPolicy(agent, releaseFolder.id, true)).toThrow(ForbiddenError)

    // Authorized folder manager enables approval on parent folder.
    setApprovalPolicy(editor, releaseFolder.id, true)

    // Even if ACL inheritance is turned off on the child document, parent folder protection still holds.
    setInheritance(admin, q4.id, false)
    const policy = resolveApprovalPolicy(loadAclContext(admin.userId, demoWorkspace().id), q4.id)
    expect(policy.required).toBe(true)
    expect(policy.direct).toBe(false)
    expect(policy.sourceItemId).toBe(releaseFolder.id)
  })

  it("routes protected web & MCP writes into proposals without mutating canonical files or search until independent human approval", async () => {
    const editor = demoActor("editor@nocs.local")
    const author = demoActor("author@nocs.local")
    const admin = demoActor("admin@nocs.local")
    const releaseFolder = demoItem("release notes")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const onboarding = demoItem("handbook/onboarding.md")
    const ws = demoWorkspace()

    setApprovalPolicy(editor, releaseFolder.id, true)

    const initialDoc = await readDocument(author, q4.id)
    const initialDisk = canonicalDiskContent(q4.path)
    const onboardingDoc = await readDocument(admin, onboarding.id)

    // 1. Web edit on protected document routes to a pending proposal.
    const webProposal = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: initialDoc.revision ?? "",
      markdown: `${initialDoc.content}\nUniqueUnapprovedWebToken991\n`,
      title: "Add release note bullet from web",
      idempotencyKey: "web-proposal-key-1",
    })
    expect(webProposal.status).toBe("proposed")
    expect(webProposal.proposalId).toBeTruthy()
    expect(webProposal.revision).toBe(initialDoc.revision)

    // Idempotent replay returns the exact same proposalId.
    const webReplay = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: initialDoc.revision ?? "",
      markdown: `${initialDoc.content}\nUniqueUnapprovedWebToken991\n`,
      title: "Add release note bullet from web",
      idempotencyKey: "web-proposal-key-1",
    })
    expect(webReplay).toEqual(webProposal)

    // 2. MCP update_document on protected document returns { status: "proposed", revision, proposalId }
    // while keeping the exact 4-tool surface intact.
    const mcp = await connectMcpForAgent()
    try {
      const tools = await mcp.client.listTools()
      expect(tools.tools.map((t) => t.name).sort()).toEqual([
        "create_document",
        "read_document",
        "search_documents",
        "update_document",
      ])

      const mcpRes = await mcp.client.callTool({
        name: "update_document",
        arguments: {
          documentId: q4.id,
          baseRevision: initialDoc.revision ?? "",
          markdown: `${initialDoc.content}\nUniqueUnapprovedMcpToken774\n`,
          title: "Agent Atlas Q4 update",
          idempotencyKey: "mcp-proposal-key-1",
          evidence: {
            reason: "Synced rollout step from onboarding handbook.",
            citations: [
              {
                kind: "internal",
                sourceItemId: onboarding.id,
                sourceRevision: onboardingDoc.revision ?? undefined,
              },
            ],
          },
        },
      })
      expect(mcpRes.isError).toBeFalsy()
      const structured = mcpRes.structuredContent as {
        status: string
        revision: string
        proposalId?: string
      }
      expect(structured.status).toBe("proposed")
      expect(structured.revision).toBe(initialDoc.revision)
      expect(structured.proposalId).toBeTruthy()

      // Canonical file on disk, readDocument, and FTS search MUST NOT include unapproved tokens.
      expect(canonicalDiskContent(q4.path)).toBe(initialDisk)
      const stillOriginal = await readDocument(admin, q4.id)
      expect(stillOriginal.revision).toBe(initialDoc.revision)
      expect(stillOriginal.content).not.toContain("UniqueUnapprovedWebToken991")
      expect(stillOriginal.content).not.toContain("UniqueUnapprovedMcpToken774")
      expect(searchDocuments(admin, ws.id, { query: "UniqueUnapprovedWebToken991" }).results).toHaveLength(0)
      expect(searchDocuments(admin, ws.id, { query: "UniqueUnapprovedMcpToken774" }).results).toHaveLength(0)

      // Independent human approver (editor) publishes the agent's proposal.
      const published = await publishProposal(editor, structured.proposalId!, {
        decisionNote: "Verified against onboarding handbook.",
      })
      expect(published.status).toBe("approved")
      expect(published.revision).not.toBe(initialDoc.revision)

      // Canonical content and FTS search update atomically upon approval.
      const afterPublish = await readDocument(admin, q4.id)
      expect(afterPublish.revision).toBe(published.revision)
      expect(afterPublish.content).toContain("UniqueUnapprovedMcpToken774")
      expect(canonicalDiskContent(q4.path)).toContain("UniqueUnapprovedMcpToken774")
      expect(searchDocuments(admin, ws.id, { query: "UniqueUnapprovedMcpToken774" }).results).toHaveLength(1)

      // Git history preserves original proposer authorship + Nocs-Proposal & Nocs-Approver trailers.
      const history = await documentHistory(admin, q4.id)
      const head = history.revisions[0]
      const agentUser = demoUser("agent.atlas@nocs.local")
      expect(head.revision).toBe(published.revision)
      expect(head.authorName).toBe(agentUser.name)
      expect(head.authorEmail).toBe(`${agentUser.id}@nocs.local`)
      expect(head.actorType).toBe("agent")
      expect(head.source).toBe("mcp")
      expect(head.tokenId).toBe("test-mcp-token")
      expect(head.proposalId).toBe(structured.proposalId)
      expect(head.approverId).toBe(editor.userId)
      expect(head.approverName).toBe(editor.user.name)

      // Evidence from the proposal is copied onto the published revision.
      const evidence = await getRevisionEvidence(admin, q4.id, published.revision)
      expect(evidence?.reason).toBe("Synced rollout step from onboarding handbook.")
      expect(evidence?.citations).toHaveLength(1)
      expect(evidence?.citations[0]?.kind).toBe("internal")

      // The other proposal (based on the now-stale revision) MUST fail with ConflictError.
      await expect(publishProposal(editor, webProposal.proposalId!)).rejects.toThrow(ConflictError)
    } finally {
      await mcp.close()
    }
  })

  it("blocks agent approval, non-approver approval, self-approval, conflicting citations, and unacknowledged stale/inferred sources", async () => {
    const editor = demoActor("editor@nocs.local")
    const author = demoActor("author@nocs.local")
    const admin = demoActor("admin@nocs.local")
    const agent = agentActor()
    const q4 = demoItem("release notes/2026-q4-release.md")
    const onboarding = demoItem("handbook/onboarding.md")

    setApprovalPolicy(editor, q4.id, true)
    const doc = await readDocument(editor, q4.id)

    // 1. Editor proposes a change themselves -> cannot self-approve.
    const selfProposal = await updateDocument(editor, {
      documentId: q4.id,
      baseRevision: doc.revision ?? "",
      markdown: `${doc.content}\nSelf-proposed change.\n`,
    })
    expect(selfProposal.status).toBe("proposed")
    await expect(publishProposal(editor, selfProposal.proposalId!)).rejects.toThrow(ForbiddenError)
    await expect(publishProposal(author, selfProposal.proposalId!)).rejects.toThrow(ForbiddenError)
    await expect(publishProposal(agent, selfProposal.proposalId!)).rejects.toThrow(ForbiddenError)

    // 2. Conflicting citation blocks approval completely.
    const conflictProposal = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: doc.revision ?? "",
      markdown: `${doc.content}\nConflicting evidence draft.\n`,
      evidence: {
        reason: "Contradicts onboarding guide.",
        citations: [
          {
            kind: "internal",
            sourceItemId: onboarding.id,
            stance: "conflicting",
          },
        ],
      },
    })
    await expect(
      publishProposal(editor, conflictProposal.proposalId!, { acknowledgeVerification: true })
    ).rejects.toThrow(InvalidInputError)

    // 3. Inferred citation requires explicit acknowledgeVerification: true.
    const inferredProposal = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: doc.revision ?? "",
      markdown: `${doc.content}\nInferred detail awaiting check.\n`,
      evidence: {
        reason: "Estimated timeline from past releases.",
        citations: [
          {
            kind: "inferred",
            summary: "Assumes 24h bake period.",
          },
        ],
      },
    })
    await expect(publishProposal(editor, inferredProposal.proposalId!)).rejects.toThrow(
      InvalidInputError
    )
    const approved = await publishProposal(editor, inferredProposal.proposalId!, {
      acknowledgeVerification: true,
    })
    expect(approved.status).toBe("approved")

    // Admin could still approve selfProposal if fresh, but now it is stale -> ConflictError.
    await expect(publishProposal(admin, selfProposal.proposalId!)).rejects.toThrow(ConflictError)
  })

  it("routes non-approver restores on protected documents into pending proposals while preserving direct approver restores and prior revisions", async () => {
    const editor = demoActor("editor@nocs.local")
    const author = demoActor("author@nocs.local")
    const agent = agentActor()
    const q4 = demoItem("release notes/2026-q4-release.md")

    // Create two revisions while still unprotected.
    const v1 = await readDocument(editor, q4.id)
    const v2 = await updateDocument(editor, {
      documentId: q4.id,
      baseRevision: v1.revision ?? "",
      markdown: `${v1.content}\nRevisionTwoMarker\n`,
    })
    expect(v2.status).toBe("published")

    // Protect the document.
    setApprovalPolicy(editor, q4.id, true)

    // Non-approver (author) and agent restores route into pending restore proposals.
    const authorRestore = await restoreDocument(author, {
      documentId: q4.id,
      targetRevision: v1.revision ?? "",
      baseRevision: v2.revision,
    })
    expect(authorRestore.status).toBe("proposed")
    expect(authorRestore.proposalId).toBeTruthy()
    expect(authorRestore.revision).toBe(v2.revision)
    expect(getProposal(authorRestore.proposalId!)?.restore_of).toBe(v1.revision)

    const agentRestore = await restoreDocument(agent, {
      documentId: q4.id,
      targetRevision: v1.revision ?? "",
      baseRevision: v2.revision,
    })
    expect(agentRestore.status).toBe("proposed")
    expect(getProposal(agentRestore.proposalId!)?.restore_of).toBe(v1.revision)

    // Canonical document is still at v2.
    expect((await readDocument(editor, q4.id)).content).toContain("RevisionTwoMarker")

    // Independent approver approves author's restore proposal.
    const publishedRestore = await publishProposal(editor, authorRestore.proposalId!)
    expect(publishedRestore.status).toBe("approved")
    const afterRestore = await readDocument(editor, q4.id)
    expect(afterRestore.content).toBe(v1.content)

    const historyAfterRestore = await documentHistory(editor, q4.id)
    expect(historyAfterRestore.revisions[0]?.restoreOf).toBe(v1.revision)
    expect(historyAfterRestore.revisions[0]?.proposalId).toBe(authorRestore.proposalId)
    expect(historyAfterRestore.revisions[0]?.approverId).toBe(editor.userId)

    // Authorized human approver can directly restore v2 again (prior revisions remain restorable).
    const directRestore = await restoreDocument(editor, {
      documentId: q4.id,
      targetRevision: v2.revision,
      baseRevision: publishedRestore.revision,
    })
    expect(directRestore.status).toBe("published")
    expect((await readDocument(editor, q4.id)).content).toContain("RevisionTwoMarker")
  })

  it("supports decline, request changes, and preserves A3 invisibility for hidden proposals", async () => {
    const admin = demoActor("admin@nocs.local")
    const hr = demoActor("hr@nocs.local")
    const author = demoActor("author@nocs.local")
    const editor = demoActor("editor@nocs.local")
    const salary = demoItem("hr/salary-bands.md")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const ws = demoWorkspace()

    // Grant hr edit on HR/salary-bands.md and enable approval protection on it.
    insertAclEntry({
      id: randomUUID(),
      itemId: salary.id,
      principalType: "user",
      principalId: hr.userId,
      capability: "edit",
      effect: "allow",
      createdBy: admin.userId,
    })
    setApprovalPolicy(admin, salary.id, true)
    setApprovalPolicy(editor, q4.id, true)

    const salaryDoc = await readDocument(hr, salary.id)
    const hrProposal = await updateDocument(hr, {
      documentId: salary.id,
      baseRevision: salaryDoc.revision ?? "",
      markdown: `${salaryDoc.content}\nConfidential L7 range update.\n`,
      title: "Secret HR Band Update",
    })
    expect(hrProposal.status).toBe("proposed")

    // Unauthorized users (author, editor) cannot see HR proposals in workspace listing or act on them.
    const authorVisible = await listProposalsForWorkspace(author, ws.id)
    expect(authorVisible.some((p) => p.id === hrProposal.proposalId)).toBe(false)
    await expect(listProposalsForDocument(author, salary.id)).rejects.toThrow(NotFoundError)
    await expect(publishProposal(editor, hrProposal.proposalId!)).rejects.toThrow(NotFoundError)
    expect(() => declineProposal(editor, hrProposal.proposalId!)).toThrow(NotFoundError)

    // Admin (authorized viewer + approver) sees the HR proposal.
    const adminVisible = await listProposalsForWorkspace(admin, ws.id)
    expect(adminVisible.some((p) => p.id === hrProposal.proposalId)).toBe(true)

    // Request changes requires a note; decline closes the proposal without touching canonical content.
    const q4Doc = await readDocument(author, q4.id)
    const p1 = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: q4Doc.revision ?? "",
      markdown: `${q4Doc.content}\nNeeds clarification.\n`,
    })
    expect(() => requestChangesOnProposal(editor, p1.proposalId!, "   ")).toThrow(InvalidInputError)
    const requested = requestChangesOnProposal(editor, p1.proposalId!, "Cite the launch checklist.")
    expect(requested.status).toBe("changes_requested")
    await expect(publishProposal(editor, p1.proposalId!)).rejects.toThrow(InvalidInputError)

    const p2 = await updateDocument(author, {
      documentId: q4.id,
      baseRevision: q4Doc.revision ?? "",
      markdown: `${q4Doc.content}\nDeclined edit.\n`,
    })
    const declined = declineProposal(editor, p2.proposalId!, "Superseded.")
    expect(declined.status).toBe("declined")
    expect(getProposal(p2.proposalId!)?.decision_note).toBe("Superseded.")
  })
})
