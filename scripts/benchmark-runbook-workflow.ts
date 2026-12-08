import { execFileSync, spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { performance } from "node:perf_hooks"

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { chromium } from "@playwright/test"

const PORT = Number(process.env.FOLIO_BENCHMARK_PORT ?? 3120)
const BASE_URL = `http://localhost:${PORT}`
const ADMIN_EMAIL = "admin@folio.local"
const REVIEWER_EMAIL = "editor@folio.local"
const DEMO_PASSWORD = process.env.FOLIO_SEED_PASSWORD ?? "folio-demo-123"
const SAMPLE_DIR = path.resolve("docs/sample-runbooks/platform-runbooks")
const CANARY_TOKEN = "CONFIDENTIAL-CANARY-9941"
const OLD_LINK = "https://status.internal/dashboard"
const NEW_LINK = "https://status.internal/oncall-v2"

function runPnpm(args: string[], env: Record<string, string>): string {
  return execFileSync("pnpm", ["--silent", ...args], {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    encoding: "utf8",
  })
}

function runGit(args: string[], cwd: string, env: Record<string, string> = {}): string {
  return execFileSync("git", args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Platform Operator",
      GIT_AUTHOR_EMAIL: "operator@example.local",
      GIT_COMMITTER_NAME: "Platform Operator",
      GIT_COMMITTER_EMAIL: "operator@example.local",
      ...env,
    },
    encoding: "utf8",
  }).trim()
}

async function waitForHealth(url: string, timeoutMs = 20_000): Promise<Record<string, unknown>> {
  const start = performance.now()
  while (performance.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`)
      if (res.ok) {
        return (await res.json()) as Record<string, unknown>
      }
    } catch {
      // Server still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error(`Timed out waiting for ${url}/api/health`)
}

async function loginApi(email: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  })
  if (!res.ok) {
    throw new Error(`API login failed for ${email} (${res.status})`)
  }
  const cookie = res.headers.getSetCookie()[0]?.split(";")[0]
  if (!cookie) throw new Error(`Missing session cookie for ${email}`)
  return cookie
}

async function connectMcp(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/api/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  })
  const client = new Client({
    name: "mdspace-t10-benchmark",
    version: "0.2.0",
  })
  await client.connect(transport)
  return client
}

type ToolOutcome = {
  ok: boolean
  structured?: Record<string, unknown>
  error?: { code?: string; message?: string; status?: number }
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
      return { ok: false, error: parsed as ToolOutcome["error"] }
    }
    return { ok: true, structured: (result.structuredContent ?? parsed) as Record<string, unknown> }
  } catch (error) {
    return { ok: false, error: { code: "client_error", message: (error as Error).message } }
  }
}

async function stopServer(child: ChildProcess | null): Promise<void> {
  if (!child || child.exitCode !== null) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL")
      resolve()
    }, 5_000)
    child.once("exit", () => {
      clearTimeout(timer)
      resolve()
    })
    child.kill("SIGTERM")
  })
}

async function benchmarkMdSpace(tmpRoot: string) {
  const dataDir = path.join(tmpRoot, "mdspace-data")
  const backupDir = path.join(tmpRoot, "mdspace-backup")
  const restoredDir = path.join(tmpRoot, "mdspace-restored")
  let server: ChildProcess | null = null

  try {
    // --- Phase 1: Setup ---
    const setupStart = performance.now()
    const seedStart = performance.now()
    runPnpm(["exec", "tsx", "scripts/seed.ts", "--data", dataDir, "--reset"], {
      FOLIO_DATA_DIR: dataDir,
    })
    const seedMs = Math.round(performance.now() - seedStart)

    const importStart = performance.now()
    const importRaw = runPnpm(
      [
        "import:folder",
        "--from",
        SAMPLE_DIR,
        "--workspace",
        "product",
        "--into",
        "Platform Runbooks",
        "--actor",
        ADMIN_EMAIL,
        "--data",
        dataDir,
        "--strict-links",
      ],
      { FOLIO_DATA_DIR: dataDir }
    )
    const importSummary = JSON.parse(importRaw) as {
      ok: boolean
      imported: Array<{ path: string; id: string }>
      validLinkCount: number
      brokenLinks: unknown[]
    }
    if (!importSummary.ok || importSummary.imported.length !== 4 || importSummary.brokenLinks.length !== 0) {
      throw new Error(`Sample folder import failed: ${importRaw}`)
    }
    const importMs = Math.round(performance.now() - importStart)

    // Create a private sibling folder via import:folder so .md, Git, documents, and FTS are authentic.
    const privateSourceDir = path.join(tmpRoot, "private-sibling-source")
    await fs.mkdir(privateSourceDir, { recursive: true })
    await fs.writeFile(
      path.join(privateSourceDir, "comp-policy.md"),
      `# Executive Incident Compensation\n\nRestricted canary: ${CANARY_TOKEN}\n`,
      "utf8"
    )
    runPnpm(
      [
        "import:folder",
        "--from",
        privateSourceDir,
        "--workspace",
        "product",
        "--into",
        "Executive Incident Comp",
        "--actor",
        ADMIN_EMAIL,
        "--data",
        dataDir,
      ],
      { FOLIO_DATA_DIR: dataDir }
    )

    // Restrict Executive Incident Comp (inherit_acl = 0, admin only) and grant Mei Chen edit on Platform Runbooks.
    const db = new DatabaseSync(path.join(dataDir, "mdspace.db"))
    db.exec("PRAGMA busy_timeout = 5000")
    const workspace = db
      .prepare("SELECT id, slug FROM workspaces WHERE slug = ?")
      .get("product") as { id: string; slug: string }
    const runbooksFolder = db
      .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
      .get(workspace.id, "platform runbooks") as { id: string }
    const privateFolder = db
      .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
      .get(workspace.id, "executive incident comp") as { id: string }
    const privateDoc = db
      .prepare("SELECT id FROM items WHERE workspace_id = ? AND path_key = ?")
      .get(workspace.id, "executive incident comp/comp-policy.md") as { id: string }
    const triageDoc = db
      .prepare(
        "SELECT i.id, d.current_revision FROM items i JOIN documents d ON d.item_id = i.id WHERE i.workspace_id = ? AND i.path_key = ?"
      )
      .get(workspace.id, "platform runbooks/oncall-triage.md") as {
      id: string
      current_revision: string
    }
    const reviewer = db
      .prepare("SELECT id, name FROM users WHERE email = ?")
      .get(REVIEWER_EMAIL) as { id: string; name: string }
    const allStaff = db
      .prepare("SELECT id FROM groups WHERE name = ?")
      .get("all-staff") as { id: string }
    const adminUser = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(ADMIN_EMAIL) as { id: string }

    // Create dedicated named agent account + grant viewer/editor roles cleanly.
    const now = new Date().toISOString()
    const agentId = randomUUID()
    db.prepare(
      "INSERT INTO users (id, email, name, password_hash, is_agent, is_admin, active, created_at) VALUES (?, ?, ?, NULL, 1, 0, 1, ?)"
    ).run(agentId, "agent.benchmark@folio.local", "Runbook Triage Agent", now)
    db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)").run(
      allStaff.id,
      agentId
    )
    // Grant document owner (Mei Chen) edit on Platform Runbooks.
    db.prepare(
      "INSERT INTO acl_entries (id, item_id, principal_type, principal_id, capability, effect, created_by, created_at) VALUES (?, ?, 'user', ?, 'edit', 'allow', ?, ?)"
    ).run(randomUUID(), runbooksFolder.id, reviewer.id, adminUser.id, now)

    // Restrict Executive Incident Comp to admin only.
    db.prepare("UPDATE items SET inherit_acl = 0 WHERE id = ?").run(privateFolder.id)
    db.prepare(
      "INSERT INTO acl_entries (id, item_id, principal_type, principal_id, capability, effect, created_by, created_at) VALUES (?, ?, 'user', ?, 'view', 'allow', ?, ?)"
    ).run(randomUUID(), privateFolder.id, adminUser.id, adminUser.id, now)
    db.prepare(
      "INSERT INTO acl_entries (id, item_id, principal_type, principal_id, capability, effect, created_by, created_at) VALUES (?, ?, 'user', ?, 'edit', 'allow', ?, ?)"
    ).run(randomUUID(), privateFolder.id, adminUser.id, adminUser.id, now)
    db.close()

    // Boot production Next.js server against the isolated benchmark directory.
    const bootStart = performance.now()
    server = spawn("pnpm", ["--silent", "start", "--port", String(PORT)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        FOLIO_DATA_DIR: dataDir,
        FOLIO_BASE_URL: BASE_URL,
        FOLIO_APP_VERSION: "0.2.0",
      },
      stdio: "ignore",
    })
    const health = await waitForHealth(BASE_URL)
    const bootMs = Math.round(performance.now() - bootStart)

    // Admin signs in over HTTP to mint agent credentials (first read-only default, then scoped write).
    const adminCookie = await loginApi(ADMIN_EMAIL)

    // Read-only by default token check.
    const readTokenRes = await fetch(`${BASE_URL}/api/tokens`, {
      method: "POST",
      headers: { cookie: adminCookie, "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({
        name: "Benchmark agent read-only",
        days: 30,
        ownerUserId: agentId,
      }),
    })
    const readToken = (await readTokenRes.json()) as { id: string; token: string; scope: string }
    if (readToken.scope !== "read") {
      throw new Error(`Expected read-only default token, got ${readToken.scope}`)
    }

    // Scoped write token targeting Platform Runbooks only.
    const writeTokenRes = await fetch(`${BASE_URL}/api/tokens`, {
      method: "POST",
      headers: { cookie: adminCookie, "content-type": "application/json", origin: BASE_URL },
      body: JSON.stringify({
        name: "Benchmark agent runbook writer",
        scope: "write",
        days: 30,
        ownerUserId: agentId,
        draftFolderId: runbooksFolder.id,
      }),
    })
    const writeToken = (await writeTokenRes.json()) as {
      id: string
      token: string
      scope: string
      draftFolderId: string
    }
    if (writeToken.scope !== "write" || writeToken.draftFolderId !== runbooksFolder.id) {
      throw new Error(`Unexpected write token response: ${JSON.stringify(writeToken)}`)
    }
    const totalSetupMs = Math.round(performance.now() - setupStart)

    // --- Phase 2: Agent Edit & Access Checks over MCP ---
    const agentStart = performance.now()
    const readClient = await connectMcp(readToken.token)
    const readOnlyWriteBlocked = await callTool(readClient, "update_document", {
      documentId: triageDoc.id,
      baseRevision: triageDoc.current_revision,
      markdown: "# Should fail\n",
    })
    await readClient.close()

    const writeClient = await connectMcp(writeToken.token)
    const agentCanarySearch = await callTool(writeClient, "search_documents", {
      workspace: "product",
      query: CANARY_TOKEN,
    })
    const agentPrivateRead = await callTool(writeClient, "read_document", {
      documentId: privateDoc.id,
    })
    const agentAbsentRead = await callTool(writeClient, "read_document", {
      documentId: randomUUID(),
    })

    const triageRead = await callTool(writeClient, "read_document", {
      documentId: triageDoc.id,
    })
    if (!triageRead.ok || typeof triageRead.structured?.markdown !== "string") {
      throw new Error(`Agent failed to read oncall-triage.md: ${JSON.stringify(triageRead)}`)
    }
    const originalMarkdown = triageRead.structured.markdown
    const baseRevision = String(triageRead.structured.revision)
    const updatedMarkdown = originalMarkdown.replace(OLD_LINK, NEW_LINK)
    if (updatedMarkdown === originalMarkdown) {
      throw new Error("Expected OLD_LINK to exist in oncall-triage.md")
    }

    const agentUpdate = await callTool(writeClient, "update_document", {
      documentId: triageDoc.id,
      baseRevision,
      markdown: updatedMarkdown,
    })
    if (!agentUpdate.ok) {
      throw new Error(`Agent update_document failed: ${JSON.stringify(agentUpdate)}`)
    }
    const agentRevision = String(agentUpdate.structured?.revision)

    // Confirm stale baseRevision is rejected with conflict.
    const staleRetry = await callTool(writeClient, "update_document", {
      documentId: triageDoc.id,
      baseRevision,
      markdown: updatedMarkdown + "\n<!-- stale -->\n",
    })

    // Confirm agent cannot write outside approved Platform Runbooks folder (e.g., Handbook).
    const dbCheck = new DatabaseSync(path.join(dataDir, "mdspace.db"), { readOnly: true })
    const handbookDoc = dbCheck
      .prepare(
        "SELECT i.id, d.current_revision FROM items i JOIN documents d ON d.item_id = i.id WHERE i.workspace_id = ? AND i.kind = 'document' AND i.path_key LIKE 'handbook/%' LIMIT 1"
      )
      .get(workspace.id) as { id: string; current_revision: string }
    dbCheck.close()
    const outOfScopeWrite = await callTool(writeClient, "update_document", {
      documentId: handbookDoc.id,
      baseRevision: handbookDoc.current_revision,
      markdown: "# Out of scope\n",
    })
    await writeClient.close()
    const agentEditMs = Math.round(performance.now() - agentStart)

    // --- Phase 3: Browser Review, Access Verification & Undo (Playwright) ---
    const browser = await chromium.launch()
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()

    // Sign in as document owner (Mei Chen).
    await page.goto(`${BASE_URL}/login`)
    await page.getByLabel("Email").fill(REVIEWER_EMAIL)
    await page.getByLabel("Password").fill(DEMO_PASSWORD)
    await page.getByRole("button", { name: "Sign in" }).click()
    await page.waitForURL(`${BASE_URL}/w/product`)

    // Reviewer access boundary checks (private sibling folder hidden in nav, search, and direct URL).
    const sidebarHasPrivate = await page.getByText("Executive Incident Comp").count()
    const reviewerSearchRes = await page.evaluate(async (q) => {
      const res = await fetch(`/api/search?workspace=product&q=${encodeURIComponent(q)}`)
      return (await res.json()) as { results?: unknown[]; total?: number }
    }, CANARY_TOKEN)
    const privateDirectResp = await page.goto(`${BASE_URL}/w/product/d/${privateDoc.id}`)
    const privateDirectStatus = privateDirectResp?.status() ?? 0
    const absentDirectResp = await page.goto(`${BASE_URL}/w/product/d/${randomUUID()}`)
    const absentDirectStatus = absentDirectResp?.status() ?? 0

    // Measure ready-workspace -> unaided browser review + diff inspection.
    await page.goto(`${BASE_URL}/w/product`)
    const reviewStart = performance.now()
    // Step 1: Open Platform Runbooks folder.
    await page.getByRole("link", { name: "Platform Runbooks" }).first().click()
    // Step 2: Open On-Call Triage Runbook (oncall-triage.md).
    await page.getByRole("link", { name: /On-Call Triage Runbook|oncall-triage/i }).first().click()
    await page.waitForURL(`${BASE_URL}/w/product/d/${triageDoc.id}`)
    const updatedLinkVisible = await page.locator(`a[href="${NEW_LINK}"]`).isVisible()
    const internalLinkPresent =
      (await page.locator('a[href*="database-failover"]').count()) > 0 ||
      (await page.getByRole("link", { name: "Database Failover" }).count()) > 0
    // Step 3: Open History view.
    await page.getByRole("link", { name: "History" }).click()
    await page.waitForURL(`${BASE_URL}/w/product/d/${triageDoc.id}/history`)
    const historyPanel = page.locator("aside")
    await historyPanel.getByText("Runbook Triage Agent").first().waitFor({ state: "visible" })
    const showsAgentAuthor = await historyPanel.getByText("Runbook Triage Agent").first().isVisible()
    const showsMcpSource = await historyPanel.getByText(/MCP/i).first().isVisible()
    // Step 4: Open Changes view inside History panel to inspect exact diff lines.
    await historyPanel.getByText("Changes", { exact: true }).click()
    await historyPanel.getByText(NEW_LINK).first().waitFor({ state: "visible" })
    const showsDiffOld = await historyPanel.getByText(OLD_LINK).first().isVisible()
    const showsDiffNew = await historyPanel.getByText(NEW_LINK).first().isVisible()
    const reviewInspectMs = Math.round(performance.now() - reviewStart)

    // Measure undo / restore time (2 clicks: Restore -> Restore as new revision).
    const undoStart = performance.now()
    await page.getByRole("button", { name: "Restore", exact: true }).first().click()
    await page.getByRole("button", { name: "Restore as new revision" }).click()
    await page.waitForURL(`${BASE_URL}/w/product/d/${triageDoc.id}`)
    const restoredLinkVisible = await page.locator(`a[href="${OLD_LINK}"]`).isVisible()
    const undoMs = Math.round(performance.now() - undoStart)

    // Verify restore created a new attributed Git revision.
    await page.goto(`${BASE_URL}/w/product/d/${triageDoc.id}/history`)
    const showsRestoreCommit = await page.getByText(/Restore of/).first().isVisible()

    // --- Phase 4: Separately-Labeled T09 Prototype Check (Simulated / Planned v0.3) ---
    const protoStart = performance.now()
    await page.goto(`${BASE_URL}/prototype/review`)
    const protoBannerVisible = await page
      .getByText(/Sample-data prototype/i)
      .first()
      .isVisible()
    await page.getByRole("tab", { name: /PR-02/ }).click()
    const protoFlagsUnverified = await page
      .getByText("Inferred · verify")
      .first()
      .isVisible()
    await page.getByRole("tab", { name: /PR-03/ }).click()
    const protoBlocksStaleApprove = await page
      .getByRole("button", { name: /Approval blocked/i })
      .isDisabled()
    const protoReviewMs = Math.round(performance.now() - protoStart)

    await browser.close()

    // Verify token revocation takes effect on the very next MCP request.
    const revokeRes = await fetch(`${BASE_URL}/api/tokens/${writeToken.id}`, {
      method: "DELETE",
      headers: { cookie: adminCookie, origin: BASE_URL },
    })
    let afterRevokeBlocked = false
    try {
      const revokedClient = await connectMcp(writeToken.token)
      const probe = await callTool(revokedClient, "read_document", { documentId: triageDoc.id })
      afterRevokeBlocked = !probe.ok
      await revokedClient.close()
    } catch {
      afterRevokeBlocked = true
    }

    // Stop server cleanly before full backup/restore recovery timing (RPO = 0 stopped snapshot).
    await stopServer(server)
    server = null

    // --- Phase 5: Full Installation Backup & Clean Restore (RTO / RPO) ---
    const backupStart = performance.now()
    runPnpm(["backup", "--data", dataDir, "--out", backupDir], { FOLIO_DATA_DIR: dataDir })
    const backupMs = Math.round(performance.now() - backupStart)

    const restoreStart = performance.now()
    runPnpm(["restore", "--data", restoredDir, "--from", backupDir, "--force"], {
      FOLIO_DATA_DIR: restoredDir,
    })
    const diagRaw = runPnpm(["diagnose", "--data", restoredDir], { FOLIO_DATA_DIR: restoredDir })
    const diag = JSON.parse(diagRaw) as { healthy?: boolean; ok?: boolean }
    const restoreRtoMs = Math.round(performance.now() - restoreStart)

    const restoredDb = new DatabaseSync(path.join(restoredDir, "mdspace.db"), { readOnly: true })
    const docCount = (restoredDb.prepare("SELECT COUNT(*) as c FROM items WHERE kind = 'document'").get() as { c: number }).c
    const aclCount = (restoredDb.prepare("SELECT COUNT(*) as c FROM acl_entries").get() as { c: number }).c
    const groupCount = (restoredDb.prepare("SELECT COUNT(*) as c FROM groups").get() as { c: number }).c
    const ftsCount = (restoredDb.prepare("SELECT COUNT(*) as c FROM documents_fts").get() as { c: number }).c
    restoredDb.close()

    const restoredTriagePath = path.join(
      restoredDir,
      "workspaces",
      workspace.id,
      "repo",
      "Platform Runbooks",
      "oncall-triage.md"
    )
    const restoredTriageText = await fs.readFile(restoredTriagePath, "utf8")
    const commitCount = Number(
      runGit(["rev-list", "--count", "HEAD"], path.join(restoredDir, "workspaces", workspace.id, "repo"))
    )

    return {
      product: "MD Space (Folio)",
      version: String(health.version ?? "0.2.0"),
      measurementType: "measured_live_isolated_instance",
      setup: {
        operatorSteps: 6,
        seedMs,
        importMs,
        bootMs,
        totalAutomatedSetupMs: totalSetupMs,
        importedDocs: importSummary.imported.length,
        verifiedRelativeLinks: importSummary.validLinkCount,
      },
      agentEdit: {
        automatedMs: agentEditMs,
        readOnlyDefaultBlockedWrite: !readOnlyWriteBlocked.ok,
        inScopeUpdateSucceeded: agentUpdate.ok,
        committedRevision: agentRevision,
        staleBaseRevisionBlocked: !staleRetry.ok && staleRetry.error?.code === "conflict",
        outOfScopeWriteBlocked: !outOfScopeWrite.ok && outOfScopeWrite.error?.code === "forbidden",
        revocationImmediate: revokeRes.ok && afterRevokeBlocked,
      },
      accessOutcomes: {
        privateSiblingHiddenFromAgentSearch:
          agentCanarySearch.ok &&
          Array.isArray(agentCanarySearch.structured?.results) &&
          agentCanarySearch.structured.results.length === 0,
        privateSiblingHiddenFromAgentRead:
          !agentPrivateRead.ok &&
          agentPrivateRead.error?.code === "not_found" &&
          agentPrivateRead.error?.code === agentAbsentRead.error?.code,
        privateSiblingHiddenFromReviewerNav: sidebarHasPrivate === 0,
        privateSiblingHiddenFromReviewerSearch:
          Array.isArray(reviewerSearchRes.results) && reviewerSearchRes.results.length === 0,
        privateSiblingDirectEqualsAbsent:
          privateDirectStatus === 404 && privateDirectStatus === absentDirectStatus,
      },
      browserReviewAndUndo: {
        reviewerClickStepsToInspectDiff: 4,
        automatedReviewInspectMs: reviewInspectMs,
        updatedLinkVisible,
        internalLinkPresent,
        showsAgentAuthor,
        showsMcpSource,
        showsExactDiff: showsDiffOld && showsDiffNew,
        undoClickSteps: 2,
        automatedUndoMs: undoMs,
        restoredLinkVisible,
        showsRestoreCommit,
      },
      prototypeSeparatelyLabeled: {
        label: "Sample-data prototype (planned for Business / v0.3 — NOT shipping enforcement)",
        route: "/prototype/review",
        automatedInspectMs: protoReviewMs,
        clearlyLabeledAsPrototype: protoBannerVisible,
        flagsUnverifiedOperationalClaim: protoFlagsUnverified,
        blocksApproveOnStaleConflictingProposal: protoBlocksStaleApprove,
      },
      fullInstallationRecovery: {
        backupMs,
        cleanRestorePlusDiagnoseRtoMs: restoreRtoMs,
        rpoStoppedSnapshot: 0,
        diagnoseHealthy: Boolean(diag.healthy ?? diag.ok),
        restoredCounts: {
          documents: docCount,
          gitCommits: commitCount,
          groups: groupCount,
          aclRules: aclCount,
          ftsRows: ftsCount,
        },
        restoredMarkdownMatchesOriginal: restoredTriageText.includes(OLD_LINK),
      },
    }
  } finally {
    await stopServer(server)
  }
}

async function benchmarkGitPrWorkflow(tmpRoot: string) {
  const gitRoot = path.join(tmpRoot, "git-pr-benchmark")
  await fs.mkdir(gitRoot, { recursive: true })
  const gitVersion = runGit(["--version"], gitRoot)

  // 1. Prove single-repo sibling folder confidentiality limit.
  const singleBare = path.join(gitRoot, "single-origin.git")
  const singleAdminWork = path.join(gitRoot, "single-admin")
  const singleAgentClone = path.join(gitRoot, "single-agent")
  runGit(["init", "--bare", singleBare], gitRoot)
  runGit(["clone", singleBare, singleAdminWork], gitRoot)
  await fs.cp(SAMPLE_DIR, path.join(singleAdminWork, "platform-runbooks"), { recursive: true })
  await fs.mkdir(path.join(singleAdminWork, "executive-incident-comp"), { recursive: true })
  await fs.writeFile(
    path.join(singleAdminWork, "executive-incident-comp", "comp-policy.md"),
    `# Executive Incident Compensation\n\nRestricted canary: ${CANARY_TOKEN}\n`
  )
  runGit(["add", "."], singleAdminWork)
  runGit(["commit", "-m", "Initial runbooks and sibling private folder"], singleAdminWork)
  runGit(["push", "origin", "HEAD:main"], singleAdminWork)

  runGit(["clone", "--branch", "main", singleBare, singleAgentClone], gitRoot)
  const leakedText = await fs.readFile(
    path.join(singleAgentClone, "executive-incident-comp", "comp-policy.md"),
    "utf8"
  )
  const singleRepoLeaksPrivateSibling = leakedText.includes(CANARY_TOKEN)

  // 2. Measure split-repo workaround required for folder confidentiality in Git.
  const splitStart = performance.now()
  const runbooksBare = path.join(gitRoot, "runbooks-origin.git")
  const privateBare = path.join(gitRoot, "private-comp-origin.git")
  const adminRunbooks = path.join(gitRoot, "admin-runbooks")
  const adminPrivate = path.join(gitRoot, "admin-private")

  runGit(["init", "--bare", runbooksBare], gitRoot)
  runGit(["init", "--bare", privateBare], gitRoot)
  runGit(["clone", runbooksBare, adminRunbooks], gitRoot)
  await fs.cp(SAMPLE_DIR, path.join(adminRunbooks, "platform-runbooks"), { recursive: true })
  await fs.mkdir(path.join(adminRunbooks, ".github"), { recursive: true })
  await fs.writeFile(
    path.join(adminRunbooks, ".github", "CODEOWNERS"),
    "/platform-runbooks/ @mei-chen\n"
  )
  runGit(["add", "."], adminRunbooks)
  runGit(["commit", "-m", "Import platform runbooks and CODEOWNERS"], adminRunbooks)
  runGit(["push", "origin", "HEAD:main"], adminRunbooks)

  runGit(["clone", privateBare, adminPrivate], gitRoot)
  await fs.writeFile(
    path.join(adminPrivate, "comp-policy.md"),
    `# Executive Incident Compensation\n\nRestricted canary: ${CANARY_TOKEN}\n`
  )
  runGit(["add", "."], adminPrivate)
  runGit(["commit", "-m", "Create separate private repo for confidential sibling"], adminPrivate)
  runGit(["push", "origin", "HEAD:main"], adminPrivate)
  const splitSetupLocalMs = Math.round(performance.now() - splitStart)

  // 3. Measure agent branch edit & push.
  const agentStart = performance.now()
  const agentWork = path.join(gitRoot, "agent-runbooks")
  runGit(["clone", "--branch", "main", runbooksBare, agentWork], gitRoot)
  runGit(["checkout", "-b", "agent/fix-oncall-dashboard-link"], agentWork)
  const triagePath = path.join(agentWork, "platform-runbooks", "oncall-triage.md")
  const orig = await fs.readFile(triagePath, "utf8")
  const next = orig.replace(OLD_LINK, NEW_LINK)
  await fs.writeFile(triagePath, next)
  runGit(["add", "platform-runbooks/oncall-triage.md"], agentWork)
  runGit(["commit", "-m", "docs(runbooks): update Service Health Dashboard URL"], agentWork, {
    GIT_AUTHOR_NAME: "Runbook Triage Agent",
    GIT_AUTHOR_EMAIL: "agent.benchmark@example.local",
    GIT_COMMITTER_NAME: "Runbook Triage Agent",
    GIT_COMMITTER_EMAIL: "agent.benchmark@example.local",
  })
  runGit(["push", "-u", "origin", "agent/fix-oncall-dashboard-link"], agentWork)
  const agentBranchPushMs = Math.round(performance.now() - agentStart)

  // 4. Measure diff inspection + merge + revert locally (forge UI steps documented separately).
  const reviewStart = performance.now()
  runGit(["fetch", "origin"], adminRunbooks)
  const diffOutput = runGit(
    ["diff", "main...origin/agent/fix-oncall-dashboard-link"],
    adminRunbooks
  )
  runGit(["merge", "--no-ff", "origin/agent/fix-oncall-dashboard-link", "-m", "Merge PR #1"], adminRunbooks)
  runGit(["push", "origin", "main"], adminRunbooks)
  const localDiffAndMergeMs = Math.round(performance.now() - reviewStart)

  const undoStart = performance.now()
  runGit(["revert", "-m", "1", "--no-edit", "HEAD"], adminRunbooks)
  runGit(["push", "origin", "main"], adminRunbooks)
  const revertedText = await fs.readFile(
    path.join(adminRunbooks, "platform-runbooks", "oncall-triage.md"),
    "utf8"
  )
  const localRevertMs = Math.round(performance.now() - undoStart)

  // 5. Mirror backup & clean restore of Git data only (note: excludes forge ACLs/branch rules/tokens).
  const backupStart = performance.now()
  const mirrorDir = path.join(gitRoot, "runbooks-mirror.git")
  runGit(["clone", "--mirror", runbooksBare, mirrorDir], gitRoot)
  const mirrorBackupMs = Math.round(performance.now() - backupStart)

  const restoreStart = performance.now()
  const restoredBare = path.join(gitRoot, "restored-runbooks.git")
  runGit(["clone", "--mirror", mirrorDir, restoredBare], gitRoot)
  const origHead = runGit(["rev-parse", "refs/heads/main"], runbooksBare)
  const restoredHead = runGit(["rev-parse", "refs/heads/main"], restoredBare)
  const mirrorRestoreMs = Math.round(performance.now() - restoreStart)

  return {
    product: "Git Pull Request Workflow (local Git CLI mechanics + documented GitHub/GitLab forge UI)",
    version: gitVersion,
    measurementType: "measured_local_git_ops_plus_documented_forge_ui",
    setup: {
      singleRepoLeaksPrivateSibling,
      splitRepoWorkaroundRequired: true,
      splitSetupLocalGitMs: splitSetupLocalMs,
      forgeOperatorStepsDocumented: 9,
    },
    agentEdit: {
      localCloneBranchCommitPushMs: agentBranchPushMs,
    },
    reviewAndUndo: {
      localDiffAndMergeMs,
      diffContainsExactChange: diffOutput.includes(OLD_LINK) && diffOutput.includes(NEW_LINK),
      localRevertMs,
      revertedContentMatchesOriginal: revertedText.includes(OLD_LINK),
      forgeBrowserReviewStepsDocumented: 6,
      forgeUndoStepsDocumented: 5,
    },
    fullInstallationRecovery: {
      gitMirrorBackupMs: mirrorBackupMs,
      gitMirrorRestoreMs: mirrorRestoreMs,
      headParityVerified: origHead === restoredHead,
      includesForgePermissionsAndBranchRules: false,
    },
  }
}

async function main() {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "folio-t10-benchmark-"))
  try {
    const mdSpace = await benchmarkMdSpace(tmpRoot)
    const gitPr = await benchmarkGitPrWorkflow(tmpRoot)

    const report = {
      generatedAt: new Date().toISOString(),
      sampleFolder: "docs/sample-runbooks/platform-runbooks",
      sampleEdit: {
        file: "oncall-triage.md",
        oldLink: OLD_LINK,
        newLink: NEW_LINK,
      },
      mdSpace,
      gitPr,
      environment: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        dockerDaemonAvailableLocally: false,
      },
    }

    const evidencePath = path.resolve("docs/handoff-evidence/t10-benchmark.json")
    await fs.mkdir(path.dirname(evidencePath), { recursive: true })
    await fs.writeFile(evidencePath, `${JSON.stringify(report, null, 2)}\n`, "utf8")
    console.log(JSON.stringify(report, null, 2))
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
