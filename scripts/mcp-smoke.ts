import { DatabaseSync } from "node:sqlite"
import { mkdirSync, writeFileSync, readFileSync } from "node:fs"
import path from "node:path"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const base = (process.env.FOLIO_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "")
const dataDir = path.resolve(process.env.FOLIO_DATA_DIR ?? ".dev-data")
const tokensFile = path.join(dataDir, "seed-tokens.json")
const seed = JSON.parse(readFileSync(tokensFile, "utf8")) as {
  agentWrite: { token: string; id: string }
  agentRead: { token: string; id: string }
  readerRead: { token: string; id: string }
}
const password = process.env.FOLIO_SEED_PASSWORD ?? "folio-demo-123"

type Check = { name: string; ok: boolean; detail?: unknown }
const checks: Check[] = []
function check(name: string, ok: boolean, detail?: unknown): void {
  checks.push({ name, ok, detail })
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` :: ${JSON.stringify(detail)}`}`)
}

async function connect(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  })
  const client = new Client({ name: "folio-smoke", version: "1.0.0" })
  await client.connect(transport)
  return client
}

type ToolOutcome = {
  ok: boolean
  structured?: Record<string, unknown>
  error?: { code?: string; message?: string; currentRevision?: string; [key: string]: unknown }
  raw?: unknown
}

async function call(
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
        structured: result.structuredContent as Record<string, unknown> | undefined,
      }
    }
    return { ok: true, structured: (result.structuredContent ?? parsed) as Record<string, unknown> }
  } catch (error) {
    return { ok: false, error: { code: "client_error", message: (error as Error).message } }
  }
}

function db(): DatabaseSync {
  const database = new DatabaseSync(path.join(dataDir, "mdspace.db"))
  database.exec("PRAGMA busy_timeout = 5000")
  return database
}

async function adminCookie(): Promise<string> {
  const response = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "admin@folio.local", password }),
  })
  if (!response.ok) throw new Error(`Admin login failed: ${response.status}`)
  const cookies = response.headers.getSetCookie()
  const cookie = cookies[0]?.split(";")[0]
  if (!cookie) throw new Error("Admin login did not set a cookie")
  return cookie
}

async function main() {
  const database = db()
  const workspace = database
    .prepare("SELECT id FROM workspaces WHERE slug = ?")
    .get("product") as { id: string } | undefined
  if (!workspace) throw new Error("Seed the demo data first")
  const folder = database
    .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
    .get(workspace.id, "release notes") as { id: string } | undefined
  const hrDoc = database
    .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
    .get(workspace.id, "hr/salary-bands.md") as { id: string } | undefined
  if (!folder || !hrDoc) throw new Error("Seed fixtures are missing")

  const writeClient = await connect(seed.agentWrite.token)
  const tools = await writeClient.listTools()
  const toolNames = tools.tools.map((tool) => tool.name).sort()
  check(
    "tools/list exposes exactly the four document tools",
    JSON.stringify(toolNames) ===
      JSON.stringify(["create_document", "read_document", "search_documents", "update_document"]),
    toolNames
  )

  const search = await call(writeClient, "search_documents", { workspace: "product", query: "release" })
  check("search returns authorized results", search.ok && Array.isArray(search.structured?.results), search)
  const q4Result = (search.structured?.results as Array<{ documentId: string; title: string }> | undefined)?.find(
    (item) => /2026.*Q4/i.test(item.title) || /2026-Q4/.test(item.title)
  )
  const q4 = q4Result ? await call(writeClient, "read_document", { documentId: q4Result.documentId }) : null
  check(
    "read_document returns Markdown and a revision",
    Boolean(q4?.ok && typeof q4.structured?.markdown === "string" && q4.structured?.revision),
    q4?.structured
  )

  const stamp = Date.now()
  const created = await call(writeClient, "create_document", {
    folderId: folder.id,
    filename: `mcp-smoke-${stamp}.md`,
    markdown: `# MCP smoke ${stamp}\n\nCreated by the verification client.\n`,
    idempotencyKey: `smoke-create-${stamp}`,
  })
  check("create_document commits a revision", created.ok && Boolean(created.structured?.revision), created)
  const documentId = String(created.structured?.documentId ?? "")
  const createRevision = String(created.structured?.revision ?? "")

  const retriedCreate = await call(writeClient, "create_document", {
    folderId: folder.id,
    filename: `mcp-smoke-${stamp}.md`,
    markdown: `# MCP smoke ${stamp}\n\nCreated by the verification client.\n`,
    idempotencyKey: `smoke-create-${stamp}`,
  })
  check(
    "create retry with the same idempotency key returns the same document",
    retriedCreate.ok && retriedCreate.structured?.documentId === documentId,
    retriedCreate
  )

  const row = database
    .prepare("SELECT path FROM items WHERE id = ?")
    .get(documentId) as { path: string } | undefined
  if (row) {
    const absolute = path.join(dataDir, "workspaces", workspace.id, "repo", row.path)
    const onDisk = readFileSync(absolute, "utf8")
    check("the created document exists as a real .md file", onDisk.includes(`# MCP smoke ${stamp}`), row.path)
  } else {
    check("the created document exists as a real .md file", false, "item row missing")
  }

  const updatedContent = `# MCP smoke ${stamp}\n\nUpdated by the verification client.\n`
  const updated = await call(writeClient, "update_document", {
    documentId,
    baseRevision: createRevision,
    markdown: updatedContent,
    idempotencyKey: `smoke-update-${stamp}`,
  })
  check("update_document commits a new revision", updated.ok && Boolean(updated.structured?.revision), updated)

  const retriedUpdate = await call(writeClient, "update_document", {
    documentId,
    baseRevision: createRevision,
    markdown: updatedContent,
    idempotencyKey: `smoke-update-${stamp}`,
  })
  check(
    "update retry with the same key returns the committed revision",
    retriedUpdate.ok && retriedUpdate.structured?.revision === updated.structured?.revision,
    retriedUpdate
  )

  const stale = await call(writeClient, "update_document", {
    documentId,
    baseRevision: createRevision,
    markdown: `${updatedContent}\nStale write.\n`,
  })
  check(
    "stale baseRevision returns a conflict with the current revision",
    !stale.ok && stale.error?.code === "conflict" && Boolean(stale.error?.currentRevision),
    stale.error
  )
  const raceDoc = await call(writeClient, "create_document", {
    folderId: folder.id,
    filename: `mcp-race-${stamp}.md`,
    markdown: `# Race ${stamp}\n`,
  })
  const raceId = String(raceDoc.structured?.documentId ?? "")
  const raceBase = String(raceDoc.structured?.revision ?? "")
  const [raceA, raceB] = await Promise.all([
    call(writeClient, "update_document", {
      documentId: raceId,
      baseRevision: raceBase,
      markdown: `# Race ${stamp}\n\nWriter A.\n`,
    }),
    call(writeClient, "update_document", {
      documentId: raceId,
      baseRevision: raceBase,
      markdown: `# Race ${stamp}\n\nWriter B.\n`,
    }),
  ])
  const wins = [raceA, raceB].filter((outcome) => outcome.ok).length
  const conflicts = [raceA, raceB].filter((outcome) => !outcome.ok && outcome.error?.code === "conflict").length
  check("two updates on one baseRevision yield one commit and one conflict", wins === 1 && conflicts === 1, {
    raceA,
    raceB,
  })

  const readClient = await connect(seed.agentRead.token)
  const readOnly = await call(readClient, "read_document", { documentId })
  check("read scope can read", readOnly.ok, readOnly.error)
  const readOnlyWrite = await call(readClient, "update_document", {
    documentId,
    baseRevision: String(updated.structured?.revision ?? ""),
    markdown: `${updatedContent}\nRead-only write.\n`,
  })
  check(
    "read-only token cannot write",
    !readOnlyWrite.ok &&
      (readOnlyWrite.error?.code === "scope_required" ||
        String(readOnlyWrite.error?.message ?? "").toLowerCase().includes("scope") ||
        String(readOnlyWrite.error?.message ?? "").includes("403")),
    readOnlyWrite.error
  )

  const absentId = "00000000-0000-4000-8000-000000000000"
  const hidden = await call(readClient, "read_document", { documentId: hrDoc.id })
  const absent = await call(readClient, "read_document", { documentId: absentId })
  check(
    "hidden document returns identical not_found payload as absent document",
    !hidden.ok &&
      hidden.error?.code === "not_found" &&
      JSON.stringify(hidden.error) === JSON.stringify(absent.error),
    { hidden: hidden.error, absent: absent.error }
  )
  const hiddenSearch = await call(readClient, "search_documents", { workspace: "product", query: "salary" })
  const absentSearch = await call(readClient, "search_documents", {
    workspace: "product",
    query: "nonexistenttermxyz999",
  })
  check(
    "hidden document search response matches absent-term search response",
    hiddenSearch.ok &&
      JSON.stringify(hiddenSearch.structured) === JSON.stringify(absentSearch.structured) &&
      Array.isArray(hiddenSearch.structured?.results) &&
      (hiddenSearch.structured?.results as unknown[]).length === 0,
    { hidden: hiddenSearch.structured, absent: absentSearch.structured }
  )

  const cookie = await adminCookie()
  const revoke = await fetch(`${base}/api/tokens/${seed.agentRead.id}`, {
    method: "DELETE",
    headers: { cookie },
  })
  check("admin can revoke a token", revoke.ok, revoke.status)
  const revokedRead = await call(readClient, "search_documents", { workspace: "product", query: "release" })
  check(
    "revoked token fails on the next request",
    !revokedRead.ok &&
      (String(revokedRead.error?.message ?? "").includes("401") ||
        String(revokedRead.error?.message ?? "").toLowerCase().includes("unauthorized") ||
        String(revokedRead.error?.message ?? "").toLowerCase().includes("revoked") ||
        revokedRead.error?.code === "unauthorized"),
    revokedRead.error
  )

  const hrUser = database
    .prepare("SELECT id FROM users WHERE email = ?")
    .get("hr@folio.local") as { id: string } | undefined
  const hrGroup = database.prepare("SELECT id FROM groups WHERE name = ?").get("hr-team") as
    | { id: string }
    | undefined
  if (hrUser && hrGroup) {
    const mint = await fetch(`${base}/api/tokens`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        name: `HR read ${stamp}`,
        scope: "read",
        days: 1,
        ownerUserId: hrUser.id,
      }),
    })
    const minted = (await mint.json().catch(() => null)) as { token?: string } | null
    if (minted?.token) {
      const hrClient = await connect(minted.token)
      const before = await call(hrClient, "read_document", { documentId: hrDoc.id })
      check("HR member can read the HR document", before.ok, before.error)
      database
        .prepare("DELETE FROM group_members WHERE group_id = ? AND user_id = ?")
        .run(hrGroup.id, hrUser.id)
      const after = await call(hrClient, "read_document", { documentId: hrDoc.id })
      check(
        "membership removal hides the document on the next request",
        !after.ok && after.error?.code === "not_found",
        after.error
      )
      await hrClient.close()
    } else {
      check("HR membership fixture", false, mint.status)
    }
  } else {
    check("HR membership fixture", false, "hr fixture missing")
  }

  await readClient.close()
  await writeClient.close()

  const failed = checks.filter((item) => !item.ok)
  const summary = {
    at: new Date().toISOString(),
    base,
    protocolNote: "MCP SDK 2.4.0 (protocol 2026-07-28 with legacy 2025-era fallback)",
    checks,
    passed: checks.length - failed.length,
    failed: failed.length,
  }
  const evidenceDir = path.join(process.cwd(), "docs", "handoff-evidence")
  mkdirSync(evidenceDir, { recursive: true })
  const evidenceFile = path.join(evidenceDir, "mcp-smoke.json")
  writeFileSync(evidenceFile, JSON.stringify(summary, null, 2))
  console.log(`\n${summary.passed}/${checks.length} checks passed. Evidence: ${evidenceFile}`)
  if (failed.length > 0) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
