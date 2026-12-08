import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeAll, describe, expect, test } from "vitest"

import { addAclRule, removeAclRule } from "@/server/acl/manage"
import { previewNewFileAccess } from "@/server/acl/resolve"
import {
  changeGroupMembership,
  createAccount,
  deactivateAccount,
  mintToken,
  revokeApiToken,
} from "@/server/admin"
import { actorFromUser } from "@/server/auth/actor"
import { createSession, resolveSession } from "@/server/auth/session"
import { hasScope, revokeToken, verifyBearerToken } from "@/server/auth/tokens"
import { getUserById, setUserActive } from "@/server/db/repo"
import {
  createDocument,
  createFolder,
  readDocument,
  searchDocuments,
  updateDocument,
} from "@/server/documents/service"
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/errors"
import {
  demoActor,
  demoGroup,
  demoItem,
  demoUser,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

type SeedTokens = {
  agentWrite: { token: string; id: string }
  agentRead: { token: string; id: string }
  readerRead: { token: string; id: string }
}

function tokens(): SeedTokens {
  return JSON.parse(
    readFileSync(path.resolve(".test-data", "seed-tokens.json"), "utf8")
  ) as SeedTokens
}

beforeAll(() => {
  seedDemoData()
})

describe("tokens", () => {
  test("a write token resolves to the agent identity and carries both scopes", () => {
    const { token, user } = verifyBearerToken(tokens().agentWrite.token)
    expect(user.email).toBe("agent.atlas@folio.local")
    expect(hasScope(token, "read")).toBe(true)
    expect(hasScope(token, "write")).toBe(true)
  })

  test("a read token cannot write", () => {
    const { token } = verifyBearerToken(tokens().agentRead.token)
    expect(hasScope(token, "read")).toBe(true)
    expect(hasScope(token, "write")).toBe(false)
  })

  test("a revoked token is rejected on the next verification", () => {
    const { id } = tokens().agentRead
    verifyBearerToken(tokens().agentRead.token)
    revokeToken(id)
    expect(() => verifyBearerToken(tokens().agentRead.token)).toThrow(UnauthorizedError)
  })

  test("a deactivated account invalidates its token", () => {
    const agent = demoUser("agent.atlas@folio.local")
    setUserActive(agent.id, false)
    try {
      expect(() => verifyBearerToken(tokens().agentWrite.token)).toThrow(UnauthorizedError)
    } finally {
      setUserActive(agent.id, true)
    }
  })

  test("invalid token shapes are rejected", () => {
    expect(() => verifyBearerToken("not-a-token")).toThrow(UnauthorizedError)
    expect(() => verifyBearerToken("mdsp_short_bad")).toThrow(UnauthorizedError)
  })

  test("new agent credentials default to read-only, opt-in draft folder scoping works, and new-file access preview matches reality", async () => {
    const admin = demoActor("admin@folio.local")
    const workspace = demoWorkspace()
    const root = demoItem("")
    const allStaff = demoGroup("all-staff")
    const readerUser = demoUser("reader@folio.local")
    const editorUser = demoUser("editor@folio.local")

    // 1. Create a fresh named AI agent and add it to all-staff so it can traverse the workspace root.
    const agentEmail = `agent.runbook.${randomUUID().slice(0, 6)}@folio.local`
    const agentId = await createAccount(admin, {
      email: agentEmail,
      name: "Runbook Bot",
      isAgent: true,
    })
    changeGroupMembership(admin, allStaff.id, agentId, true)

    // 2. Minting without an explicit scope defaults strictly to read-only.
    const defaultMinted = mintToken(admin, {
      ownerUserId: agentId,
      name: "Default agent token",
      days: 30,
    })
    expect(defaultMinted.scope).toBe("read")
    const verifiedDefault = verifyBearerToken(defaultMinted.raw)
    expect(hasScope(verifiedDefault.token, "read")).toBe(true)
    expect(hasScope(verifiedDefault.token, "write")).toBe(false)

    // 3. Create one approved draft folder and explicitly opt into write access for it.
    const draftsFolder = await createFolder(admin, root.id, `Drafts-${randomUUID().slice(0, 6)}`)
    const writeMinted = mintToken(admin, {
      ownerUserId: agentId,
      name: "Drafts writer token",
      scope: "write",
      days: 30,
      draftFolderId: draftsFolder.id,
    })
    expect(writeMinted.scope).toBe("write")
    expect(writeMinted.draftFolderId).toBe(draftsFolder.id)

    // 4. Add a direct deny rule for reader@folio.local on the draft folder and verify previewNewFileAccess reflects it.
    const denyReader = addAclRule(admin, draftsFolder.id, {
      principalType: "user",
      principalId: readerUser.id,
      capability: "view",
      effect: "deny",
    })

    const preview = previewNewFileAccess(workspace.id, draftsFolder.id)
    const previewAgent = preview.find((row) => row.userId === agentId)
    const previewEditor = preview.find((row) => row.userId === editorUser.id)
    const previewReader = preview.find((row) => row.userId === readerUser.id)

    expect(previewAgent).toMatchObject({ canView: true, canEdit: true, isAgent: true })
    expect(previewEditor).toMatchObject({ canView: true, canEdit: false })
    expect(previewReader).toMatchObject({ canView: false, canEdit: false })

    // 5. Agent creates a real document inside the approved draft folder; verify actual access matches preview.
    const agentUserRow = getUserById(agentId)!
    const mcpAgent = actorFromUser(agentUserRow, "mcp", {
      id: writeMinted.id,
      scopes: "read,write",
    })
    const marker = `draftpreview${Date.now()}`
    const created = await createDocument(mcpAgent, {
      folderId: draftsFolder.id,
      filename: `agent-draft-${marker}.md`,
      markdown: `# Agent Draft ${marker}\n\nScoped draft content ${marker}.\n`,
    })

    // Allowed reviewer (editor) can read & search the agent-created file, but not edit it.
    const editorActor = demoActor("editor@folio.local")
    const editorRead = await readDocument(editorActor, created.documentId)
    expect(editorRead.content).toContain(marker)
    await expect(
      updateDocument(editorActor, {
        documentId: created.documentId,
        baseRevision: created.revision,
        markdown: "# Blocked edit\n",
      })
    ).rejects.toBeInstanceOf(ForbiddenError)

    // Denied role (reader) cannot open or find the agent-created file.
    const readerActor = demoActor("reader@folio.local")
    await expect(readDocument(readerActor, created.documentId)).rejects.toBeInstanceOf(NotFoundError)
    const readerSearch = searchDocuments(readerActor, workspace.id, { query: marker })
    expect(readerSearch.results).toHaveLength(0)

    // Agent cannot write outside its approved draft folder (e.g., Handbook).
    await expect(
      createDocument(mcpAgent, {
        folderId: demoItem("handbook").id,
        filename: `out-of-scope-${marker}.md`,
        markdown: "# Out of scope\n",
      })
    ).rejects.toBeInstanceOf(ForbiddenError)

    // 6. Revoking the token takes effect on the very next request.
    revokeApiToken(admin, writeMinted.id)
    expect(() => verifyBearerToken(writeMinted.raw)).toThrow(UnauthorizedError)

    // Clean up deny rule.
    removeAclRule(admin, denyReader.id)
  })

  test("account deactivation and group offboarding take effect immediately on both web and MCP", async () => {
    const admin = demoActor("admin@folio.local")
    const workspace = demoWorkspace()
    const hrGroup = demoGroup("hr-team")
    const allStaff = demoGroup("all-staff")
    const hrDoc = demoItem("hr/salary-bands.md")

    // Create a temporary employee with both a web session cookie and an MCP read token.
    const tempEmail = `offboard.${randomUUID().slice(0, 6)}@folio.local`
    const tempUserId = await createAccount(admin, {
      email: tempEmail,
      name: "Temp Operator",
      password: "temp-password-123",
    })
    changeGroupMembership(admin, allStaff.id, tempUserId, true)
    changeGroupMembership(admin, hrGroup.id, tempUserId, true)

    const webSession = createSession(tempUserId)
    const mcpToken = mintToken(admin, {
      ownerUserId: tempUserId,
      name: "Temp MCP read",
      scope: "read",
      days: 7,
    })

    // Both web session and MCP token work and can access HR document before offboarding.
    expect(resolveSession(webSession.token)?.id).toBe(tempUserId)
    expect(verifyBearerToken(mcpToken.raw).user.id).toBe(tempUserId)
    const tempUser = getUserById(tempUserId)!
    const webActor = actorFromUser(tempUser, "web")
    const mcpActor = actorFromUser(tempUser, "mcp", { id: mcpToken.id, scopes: "read" })
    expect((await readDocument(webActor, hrDoc.id)).id).toBe(hrDoc.id)
    expect((await readDocument(mcpActor, hrDoc.id)).id).toBe(hrDoc.id)

    // 1. Group offboarding removes HR access on the very next web AND MCP request.
    changeGroupMembership(admin, hrGroup.id, tempUserId, false)
    await expect(readDocument(webActor, hrDoc.id)).rejects.toBeInstanceOf(NotFoundError)
    await expect(readDocument(mcpActor, hrDoc.id)).rejects.toBeInstanceOf(NotFoundError)
    expect(searchDocuments(webActor, workspace.id, { query: "salary" }).results).toHaveLength(0)
    expect(searchDocuments(mcpActor, workspace.id, { query: "salary" }).results).toHaveLength(0)

    // 2. Account deactivation invalidates BOTH the live web session AND the MCP Bearer token immediately.
    deactivateAccount(admin, tempUserId, false)
    expect(resolveSession(webSession.token)).toBeNull()
    expect(() => verifyBearerToken(mcpToken.raw)).toThrow(UnauthorizedError)
  })
})
