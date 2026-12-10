import { execFileSync, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { promises as fs } from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

type Snapshot = {
  users: number
  groups: number
  memberships: number
  workspaces: number
  items: number
  documents: number
  aclEntries: number
  ftsRows: number
  mdFiles: Record<string, string>
  gitHeads: Record<string, string[]>
}

async function walkMarkdownHashes(repo: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  const stack = [""]
  while (stack.length > 0) {
    const rel = stack.pop() ?? ""
    const abs = path.join(repo, rel)
    const entries = await fs.readdir(abs, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.name === ".git" || entry.name.startsWith(".")) continue
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        stack.push(nextRel)
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        const bytes = await fs.readFile(path.join(repo, nextRel))
        result[nextRel] = createHash("sha256").update(bytes).digest("hex")
      }
    }
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)))
}

async function captureSnapshot(dataDir: string): Promise<Snapshot> {
  const db = new DatabaseSync(path.join(dataDir, "nocs.db"), { readOnly: true })
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as { c: number }).c
  const workspaceIds = (
    db.prepare("SELECT id FROM workspaces ORDER BY id").all() as Array<{ id: string }>
  ).map((row) => row.id)

  const snapshot: Snapshot = {
    users: count("users"),
    groups: count("groups"),
    memberships: count("group_members"),
    workspaces: count("workspaces"),
    items: count("items"),
    documents: count("documents"),
    aclEntries: count("acl_entries"),
    ftsRows: count("documents_fts"),
    mdFiles: {},
    gitHeads: {},
  }
  db.close()

  for (const wsId of workspaceIds) {
    const repo = path.join(dataDir, "workspaces", wsId, "repo")
    const files = await walkMarkdownHashes(repo)
    for (const [rel, hash] of Object.entries(files)) {
      snapshot.mdFiles[`${wsId}/${rel}`] = hash
    }
    const log = execFileSync("git", ["-C", repo, "log", "--format=%H|%an|%s"], {
      encoding: "utf8",
    })
      .trim()
      .split("\n")
      .filter(Boolean)
    snapshot.gitHeads[wsId] = log
  }

  return snapshot
}

function runPnpm(args: string[], env: Record<string, string>): string {
  return execFileSync("pnpm", args, {
    cwd: process.cwd(),
    env: { ...process.env, ...env },
    encoding: "utf8",
  })
}

async function waitForHealth(port: number): Promise<Record<string, unknown>> {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`)
      if (res.ok) return (await res.json()) as Record<string, unknown>
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Server on port ${port} did not become healthy`)
}

async function main() {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "nocs-t05-rehearse-"))
  const sourceDir = path.join(tmpRoot, "source-data")
  const backupDir = path.join(tmpRoot, "backup")
  const restoredDir = path.join(tmpRoot, "restored-data")
  const port = Number(process.env.NOCS_REHEARSE_PORT ?? 3109)

  let serverProc: ReturnType<typeof spawn> | null = null
  try {
    // 1. Seed a realistic source installation (users, groups, ACLs, Git history, .md files).
    runPnpm(["exec", "tsx", "scripts/ops/seed.ts", "--data", sourceDir, "--reset"], {
      NOCS_DATA_DIR: sourceDir,
    })

    // Add a custom edit + new group + ACL rule so rehearsal proves post-seed state survives restore.
    runPnpm(
      [
        "exec",
        "tsx",
        "-e",
        `
        import { randomUUID } from "node:crypto"
        import { addAclRule } from "@/server/acl/manage"
        import { actorFromUser } from "@/server/auth/actor"
        import { addGroupMember, createGroup, getItemByPathKey, getUserByEmail, listWorkspaces } from "@/server/db/repo"
        import { createDocument } from "@/server/documents/service"
        import { closeDb } from "@/server/db/client"
        ;(async () => {
          const admin = actorFromUser(getUserByEmail("admin@nocs.local")!, "web")
          const editor = actorFromUser(getUserByEmail("editor@nocs.local")!, "web")
          const reader = getUserByEmail("reader@nocs.local")!
          const ws = listWorkspaces()[0]!
          const releaseFolder = getItemByPathKey(ws.id, "release notes")!
          const opsGroupId = randomUUID()
          createGroup(opsGroupId, "oncall-ops")
          addGroupMember(opsGroupId, reader.id)
          const doc = await createDocument(editor, {
            folderId: releaseFolder.id,
            filename: "incident-runbook.md",
            markdown: "# Incident Runbook\\n\\nVerified backup and restore parity token: REHEARSE-T05.\\n",
          })
          addAclRule(admin, doc.documentId, {
            principalType: "group",
            principalId: opsGroupId,
            capability: "view",
            effect: "allow",
          })
          closeDb()
        })().catch((e) => { console.error(e); process.exit(1) })
        `,
      ],
      { NOCS_DATA_DIR: sourceDir }
    )

    const before = await captureSnapshot(sourceDir)

    // 2. Consistent backup with restricted permissions.
    const backupStart = Date.now()
    runPnpm(["backup", "--data", sourceDir, "--out", backupDir, "--force"], {
      NOCS_DATA_DIR: sourceDir,
      NOCS_APP_VERSION: "0.2.2",
    })
    const backupDurationMs = Date.now() - backupStart

    const backupDirMode = (await fs.stat(backupDir)).mode & 0o777
    const backupDbMode = (await fs.stat(path.join(backupDir, "nocs.db"))).mode & 0o777
    const backupManifestMode = (await fs.stat(path.join(backupDir, "manifest.json"))).mode & 0o777
    if (backupDirMode !== 0o700 || backupDbMode !== 0o600 || backupManifestMode !== 0o600) {
      throw new Error(
        `Backup permissions not restricted: dir=${backupDirMode.toString(8)} db=${backupDbMode.toString(8)} manifest=${backupManifestMode.toString(8)}`
      )
    }

    // 3. Clean-instance restore onto an empty target directory + boot production server (measure RTO).
    const rtoStart = Date.now()
    runPnpm(["restore", "--data", restoredDir, "--from", backupDir, "--force"], {
      NOCS_DATA_DIR: restoredDir,
    })
    const restoreDurationMs = Date.now() - rtoStart

    // Verify read-only diagnostics pass on restored data directory.
    runPnpm(["diagnose", "--data", restoredDir], { NOCS_DATA_DIR: restoredDir })

    const after = await captureSnapshot(restoredDir)
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      throw new Error(
        `Snapshot mismatch after restore:\nBEFORE=${JSON.stringify(before, null, 2)}\nAFTER=${JSON.stringify(after, null, 2)}`
      )
    }

    // Boot production server directly (detached process group, stdio ignored) so Linux CI never hangs on orphan grandchildren.
    const nextBin = path.join(process.cwd(), "node_modules/.bin/next")
    serverProc = spawn(nextBin, ["start", "--port", String(port)], {
      cwd: process.cwd(),
      detached: true,
      env: {
        ...process.env,
        NOCS_DATA_DIR: restoredDir,
        NOCS_BASE_URL: `http://127.0.0.1:${port}`,
        NOCS_ALLOWED_ORIGINS: `http://127.0.0.1:${port}`,
        NOCS_ALLOWED_HOSTS: `127.0.0.1:${port}`,
        NOCS_APP_VERSION: "0.2.2",
      },
      stdio: "ignore",
    })

    const health = await waitForHealth(port)
    const totalRtoMs = Date.now() - rtoStart

    // Sign in as reader@nocs.local, verify authorized search finds custom runbook & HR remains hidden.
    const loginRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "reader@nocs.local", password: "nocs-demo-123" }),
    })
    if (!loginRes.ok) throw new Error(`Login on restored instance failed: ${loginRes.status}`)
    const cookie = loginRes.headers.getSetCookie()[0]?.split(";")[0] ?? ""

    const searchRunbook = (await (
      await fetch(`http://127.0.0.1:${port}/api/search?workspace=product&q=REHEARSE-T05`, {
        headers: { cookie },
      })
    ).json()) as { count: number; results: Array<{ title: string }> }
    if (searchRunbook.count !== 1) {
      throw new Error(`Expected restored custom runbook in search, got: ${JSON.stringify(searchRunbook)}`)
    }

    const searchHidden = (await (
      await fetch(`http://127.0.0.1:${port}/api/search?workspace=product&q=salary`, {
        headers: { cookie },
      })
    ).json()) as { count: number; results: unknown[] }
    if (searchHidden.count !== 0) {
      throw new Error(`Expected HR document to stay hidden after restore, got: ${JSON.stringify(searchHidden)}`)
    }

    const report = {
      ok: true,
      rehearsedAt: new Date().toISOString(),
      backupPermissions: {
        dir: `0${backupDirMode.toString(8)}`,
        database: `0${backupDbMode.toString(8)}`,
        manifest: `0${backupManifestMode.toString(8)}`,
      },
      metrics: {
        backupDurationMs,
        restoreAndReindexMs: restoreDurationMs,
        totalCleanRestoreRtoMs: totalRtoMs,
        rpoNote: "0 data loss for stopped-instance snapshot; <= backup interval (recommended daily or hourly) for unplanned host loss",
      },
      health,
      parity: {
        users: after.users,
        groups: after.groups,
        memberships: after.memberships,
        workspaces: after.workspaces,
        items: after.items,
        documents: after.documents,
        aclEntries: after.aclEntries,
        ftsRows: after.ftsRows,
        mdFilesMatched: Object.keys(after.mdFiles).length,
        gitCommitsMatched: Object.values(after.gitHeads).reduce((sum, list) => sum + list.length, 0),
        exactHashParity: true,
      },
      liveChecks: {
        restoredLogin: true,
        customRunbookSearchable: true,
        restrictedHrStillHidden: true,
      },
    }

    console.log(JSON.stringify(report, null, 2))
  } finally {
    if (serverProc && serverProc.pid && serverProc.exitCode === null) {
      const pid = serverProc.pid
      try {
        process.kill(-pid, "SIGTERM")
      } catch {
        serverProc.kill("SIGTERM")
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            process.kill(-pid, "SIGKILL")
          } catch {
            serverProc?.kill("SIGKILL")
          }
          resolve()
        }, 3_000)
        serverProc?.once("exit", () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
