import { execFileSync } from "node:child_process"
import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const base = (process.env.FOLIO_BASE_URL ?? "http://localhost:3110").replace(/\/+$/, "")
const dataDir = path.resolve(process.env.FOLIO_DATA_DIR ?? ".mcp-qualify-data")
const adminEmail = process.env.FOLIO_ADMIN_EMAIL ?? "admin@folio.local"
const adminPassword = process.env.FOLIO_SEED_PASSWORD ?? "folio-demo-123"

type Check = { name: string; ok: boolean; detail?: unknown }
const checks: Check[] = []

function record(name: string, ok: boolean, detail?: unknown): void {
  checks.push({ name, ok, detail })
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` :: ${JSON.stringify(detail)}`}`)
}

async function connectMcp(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  })
  const client = new Client({
    name: "mdspace-pilot-qualifier",
    version: "0.2.0",
  })
  await client.connect(transport)
  return client
}

type ToolOutcome = {
  ok: boolean
  structured?: Record<string, unknown>
  error?: { code?: string; message?: string; status?: number; [key: string]: unknown }
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown>
): Promise<ToolOutcome> {
  try {
    const result = await client.callTool({ name, arguments: args })
    const text = (result.content ?? []).find(
      (item): item is { type: "text"; text: string } => item.type === "text"
    )?.text
    let parsed: Record<string, unknown> | undefined
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : undefined
    } catch {
      parsed = undefined
    }
    if (result.isError) {
      return {
        ok: false,
        error: parsed as ToolOutcome["error"],
      }
    }
    return {
      ok: true,
      structured: (result.structuredContent ?? parsed) as Record<string, unknown>,
    }
  } catch (error) {
    return { ok: false, error: { code: "client_error", message: (error as Error).message } }
  }
}

async function loginAdmin(): Promise<string> {
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  })
  if (!response.ok) throw new Error(`Admin login failed (${response.status})`)
  const cookie = response.headers.getSetCookie()[0]?.split(";")[0]
  if (!cookie) throw new Error("Admin login returned no session cookie")
  return cookie
}

async function main() {
  const clientPkg = JSON.parse(
    readFileSync(
      path.join(process.cwd(), "node_modules/@modelcontextprotocol/client/package.json"),
      "utf8"
    )
  ) as { name: string; version: string }

  const healthRes = await fetch(`${base}/api/health`)
  const health = (await healthRes.json()) as { ok?: boolean; version?: string }
  record("private instance /api/health is reachable", healthRes.ok && Boolean(health.ok), health)

  const db = new DatabaseSync(path.join(dataDir, "mdspace.db"))
  db.exec("PRAGMA busy_timeout = 5000")

  const workspace = db
    .prepare("SELECT id, slug FROM workspaces WHERE slug = ?")
    .get("product") as { id: string; slug: string } | undefined
  if (!workspace) throw new Error("Missing product workspace in qualification dataset")

  const rootFolder = db
    .prepare("SELECT id FROM items WHERE workspace_id = ? AND parent_id IS NULL AND kind = 'folder'")
    .get(workspace.id) as { id: string } | undefined
  const handbook = db
    .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
    .get(workspace.id, "handbook") as { id: string } | undefined
  const hrDoc = db
    .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
    .get(workspace.id, "hr/salary-bands.md") as { id: string } | undefined
  const allStaff = db
    .prepare("SELECT id FROM groups WHERE name = ?")
    .get("all-staff") as { id: string } | undefined
  if (!rootFolder || !handbook || !hrDoc || !allStaff) {
    throw new Error("Missing seed fixtures for qualification")
  }

  // Create a dedicated pilot agent service account and one approved Drafts folder.
  const stamp = Date.now()
  const agentId = randomUUID()
  const agentEmail = `agent.runbook-pilot-${stamp}@folio.local`
  const now = new Date().toISOString()
  db.prepare(
    "INSERT INTO users (id, email, name, password_hash, is_agent, is_admin, active, created_at) VALUES (?, ?, ?, NULL, 1, 0, 1, ?)"
  ).run(agentId, agentEmail, "Runbook Pilot Agent", now)
  db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)").run(
    allStaff.id,
    agentId
  )

  const draftsFolderId = randomUUID()
  const draftsName = `Runbook Drafts ${stamp}`
  db.prepare(
    "INSERT INTO items (id, workspace_id, parent_id, kind, name, path, path_key, inherit_acl, created_at, updated_at) VALUES (?, ?, ?, 'folder', ?, ?, ?, 1, ?, ?)"
  ).run(
    draftsFolderId,
    workspace.id,
    rootFolder.id,
    draftsName,
    draftsName,
    draftsName.toLowerCase(),
    now,
    now
  )

  const cookie = await loginAdmin()

  // 1. Mint default token (omitting scope) -> verify read-only by default.
  const readMintRes = await fetch(`${base}/api/tokens`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json", origin: base },
    body: JSON.stringify({
      name: `Pilot read-only default ${stamp}`,
      days: 30,
      ownerUserId: agentId,
    }),
  })
  const readMint = (await readMintRes.json()) as { token?: string; id?: string; scope?: string }
  record(
    "default agent token mints as read-only via POST /api/tokens",
    readMintRes.status === 201 && readMint.scope === "read" && Boolean(readMint.token),
    { status: readMintRes.status, scope: readMint.scope }
  )

  // Verify read-only token cannot write to Drafts.
  const readOnlyClient = await connectMcp(readMint.token!)
  const blockedDraftWrite = await callTool(readOnlyClient, "create_document", {
    folderId: draftsFolderId,
    filename: "blocked-by-readonly.md",
    markdown: "# Should fail\n",
  })
  record(
    "read-only agent token cannot create a draft",
    !blockedDraftWrite.ok,
    blockedDraftWrite.error
  )
  await readOnlyClient.close()

  // 2. Explicitly opt into write scope for ONE approved Drafts folder.
  const writeMintRes = await fetch(`${base}/api/tokens`, {
    method: "POST",
    headers: { cookie, "content-type": "application/json", origin: base },
    body: JSON.stringify({
      name: `Pilot drafts writer ${stamp}`,
      scope: "write",
      days: 30,
      ownerUserId: agentId,
      draftFolderId: draftsFolderId,
    }),
  })
  const writeMint = (await writeMintRes.json()) as {
    token?: string
    id?: string
    scope?: string
    draftFolderId?: string
  }
  record(
    "explicit draft-folder-scoped write token mints cleanly",
    writeMintRes.status === 201 &&
      writeMint.scope === "write" &&
      writeMint.draftFolderId === draftsFolderId &&
      Boolean(writeMint.token),
    { status: writeMintRes.status, scope: writeMint.scope, draftFolderId: writeMint.draftFolderId }
  )

  // 3. Connect qualified MCP client and exercise the exact pilot runbook workflow.
  const writeClient = await connectMcp(writeMint.token!)

  // 3a. Verify hidden HR branch is completely invisible over MCP.
  const hrSearch = await callTool(writeClient, "search_documents", {
    workspace: "product",
    query: "salary",
  })
  const hrRead = await callTool(writeClient, "read_document", { documentId: hrDoc.id })
  record(
    "hidden HR sibling folder stays invisible in MCP search and direct read",
    hrSearch.ok &&
      Array.isArray(hrSearch.structured?.results) &&
      (hrSearch.structured?.results as unknown[]).length === 0 &&
      !hrRead.ok &&
      hrRead.error?.code === "not_found",
    { hrSearch: hrSearch.structured, hrRead: hrRead.error }
  )

  // 3b. Create a draft runbook inside the approved Drafts folder.
  const created = await callTool(writeClient, "create_document", {
    folderId: draftsFolderId,
    filename: "oncall-triage.md",
    markdown:
      "# On-Call Triage Runbook\n\nCheck status at [Status Board](https://old-status.internal/dashboard).\n",
    idempotencyKey: `qualify-create-${stamp}`,
  })
  const draftDocId = String(created.structured?.documentId ?? "")
  const rev1 = String(created.structured?.revision ?? "")
  record(
    "in-scope draft create succeeds in approved Drafts folder",
    created.ok && Boolean(draftDocId) && Boolean(rev1),
    created
  )

  // 3c. Read back via MCP and apply an in-scope link correction using baseRevision.
  const readBack = await callTool(writeClient, "read_document", { documentId: draftDocId })
  const updated = await callTool(writeClient, "update_document", {
    documentId: draftDocId,
    baseRevision: String(readBack.structured?.revision ?? ""),
    markdown:
      "# On-Call Triage Runbook\n\nCheck status at [Status Board](https://status.internal/oncall).\n",
    idempotencyKey: `qualify-update-${stamp}`,
  })
  const rev2 = String(updated.structured?.revision ?? "")
  record(
    "in-scope draft link correction succeeds with baseRevision and commits a new revision",
    readBack.ok && updated.ok && Boolean(rev2) && rev2 !== rev1,
    { rev1, rev2, updated }
  )

  // 3d. Verify out-of-scope write (Handbook folder) is strictly denied.
  const outOfScope = await callTool(writeClient, "create_document", {
    folderId: handbook.id,
    filename: `out-of-scope-${stamp}.md`,
    markdown: "# Should be rejected\n",
  })
  record(
    "out-of-scope write outside approved Drafts folder is rejected",
    !outOfScope.ok && outOfScope.error?.code === "forbidden",
    outOfScope.error
  )

  // 3e. Verify real .md file on disk and server-derived Git authorship trailers.
  const repoDir = path.join(dataDir, "workspaces", workspace.id, "repo")
  const diskContent = readFileSync(path.join(repoDir, draftsName, "oncall-triage.md"), "utf8")
  const commitBody = execFileSync("git", ["-C", repoDir, "show", "-s", "--format=%an%n%B", rev2], {
    encoding: "utf8",
  })
  record(
    "draft edit persists as UTF-8 .md with verified agent/MCP/token Git trailers",
    diskContent.includes("https://status.internal/oncall") &&
      commitBody.includes("Runbook Pilot Agent") &&
      commitBody.includes("MdSpace-Actor-Type: agent") &&
      commitBody.includes("MdSpace-Source: mcp") &&
      commitBody.includes(`MdSpace-Token: ${writeMint.id}`),
    { commitBody: commitBody.trim() }
  )

  // 4. Revoke the write token and verify rejection on the very next MCP request.
  const revokeRes = await fetch(`${base}/api/tokens/${writeMint.id}`, {
    method: "DELETE",
    headers: { cookie, origin: base },
  })
  const afterRevoke = await callTool(writeClient, "read_document", { documentId: draftDocId })
  record(
    "token revocation blocks the very next MCP request",
    revokeRes.ok && !afterRevoke.ok,
    { revokeStatus: revokeRes.status, afterRevoke: afterRevoke.error }
  )

  await writeClient.close()
  db.close()

  const failed = checks.filter((item) => !item.ok)
  const report = {
    at: new Date().toISOString(),
    serverBaseUrl: base,
    serverVersion: health.version ?? "0.2.0",
    qualifiedTransportClient: `${clientPkg.name}@${clientPkg.version}`,
    mcpProtocolRevision: "2026-07-28 (with stateless 2025 fallback)",
    passed: checks.length - failed.length,
    total: checks.length,
    checks,
  }

  const evidenceDir = path.join(process.cwd(), "docs", "handoff-evidence")
  mkdirSync(evidenceDir, { recursive: true })
  const evidencePath = path.join(evidenceDir, "mcp-qualification.json")
  writeFileSync(evidencePath, JSON.stringify(report, null, 2))
  console.log(`\n${report.passed}/${report.total} qualification checks passed. Evidence: ${evidencePath}`)
  if (failed.length > 0) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
