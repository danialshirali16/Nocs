import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createDocument, folderDocumentAuthors, updateDocument } from "@/server/documents/service"
import { signWebhookBody } from "@/server/documents/webhook"
import { agentActor, demoActor, demoItem, demoWorkspace, seedDemoData } from "./fixtures"

const originalUrl = process.env.NOCS_AGENT_EDIT_WEBHOOK_URL
const originalSecret = process.env.NOCS_AGENT_EDIT_WEBHOOK_SECRET

beforeEach(() => {
  seedDemoData()
})

afterEach(() => {
  vi.restoreAllMocks()
  if (originalUrl === undefined) delete process.env.NOCS_AGENT_EDIT_WEBHOOK_URL
  else process.env.NOCS_AGENT_EDIT_WEBHOOK_URL = originalUrl
  if (originalSecret === undefined) delete process.env.NOCS_AGENT_EDIT_WEBHOOK_SECRET
  else process.env.NOCS_AGENT_EDIT_WEBHOOK_SECRET = originalSecret
})

describe("T11b agent edit handoff webhook & author revisions", () => {
  it("fires metadata-only signed webhook on agent writes and skips ordinary human web writes", async () => {
    const workspace = demoWorkspace()
    const releaseNotes = demoItem("release notes")
    const author = demoActor("author@nocs.local")
    const agent = agentActor()
    const secret = "test-webhook-secret-t11b"
    process.env.NOCS_AGENT_EDIT_WEBHOOK_URL = "https://hooks.example.test/nocs-agent"
    process.env.NOCS_AGENT_EDIT_WEBHOOK_SECRET = secret

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    // Human web create/update must NOT trigger the agent-edit webhook.
    const humanCreated = await createDocument(author, {
      folderId: releaseNotes.id,
      filename: "human-note.md",
      markdown: "# Human Note\n\nSECRET-HUMAN-BODY-111\n",
    })
    const humanUpdated = await updateDocument(author, {
      documentId: humanCreated.documentId,
      baseRevision: humanCreated.revision,
      markdown: "# Human Note\n\nUpdated by human.\n",
    })
    expect(fetchMock).toHaveBeenCalledTimes(0)

    // Agent MCP update MUST fire a metadata-only webhook with HMAC signature and reviewDiffUrl.
    const agentUpdated = await updateDocument(agent, {
      documentId: humanCreated.documentId,
      baseRevision: humanUpdated.revision,
      markdown: "# Human Note\n\nSECRET-AGENT-BODY-999\n",
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, init] = fetchMock.mock.calls[0]!
    expect(calledUrl).toBe("https://hooks.example.test/nocs-agent")
    const body = String(init?.body ?? "")
    expect(body).not.toContain("SECRET-AGENT-BODY-999")
    const parsed = JSON.parse(body) as {
      event: string
      documentId: string
      revision: string
      actorType: string
      source: string
      reviewDiffUrl: string
    }
    expect(parsed.event).toBe("document.agent_updated")
    expect(parsed.documentId).toBe(humanCreated.documentId)
    expect(parsed.revision).toBe(agentUpdated.revision)
    expect(parsed.actorType).toBe("agent")
    expect(parsed.source).toBe("mcp")
    expect(parsed.reviewDiffUrl).toContain(
      `/w/${workspace.slug}/d/${humanCreated.documentId}/history?revision=${agentUpdated.revision}`
    )
    const headers = init?.headers as Record<string, string>
    expect(headers["x-nocs-signature-256"]).toBe(signWebhookBody(body, secret))

    // folderDocumentAuthors exposes revision for authorized docs and never leaks hidden docs.
    const authors = await folderDocumentAuthors(author, workspace.id, [
      "Release Notes/human-note.md",
      "HR/salary-bands.md",
    ])
    const noteAuthor = authors.get("Release Notes/human-note.md")
    expect(noteAuthor?.revision).toBe(agentUpdated.revision)
    expect(noteAuthor?.actorType).toBe("agent")
    expect(noteAuthor?.source).toBe("mcp")
    expect(authors.has("HR/salary-bands.md")).toBe(false)
  })
})
