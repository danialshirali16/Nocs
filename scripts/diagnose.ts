import { promises as fs } from "node:fs"
import path from "node:path"

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  return undefined
}

const dataArg = arg("--data")
if (dataArg) process.env.FOLIO_DATA_DIR = path.resolve(dataArg)

async function walkWorkspaceFiles(repo: string): Promise<{ mdFiles: string[]; tempFiles: string[] }> {
  const mdFiles: string[] = []
  const tempFiles: string[] = []
  const stack: string[] = [""]

  while (stack.length > 0) {
    const relativeDir = stack.pop() ?? ""
    const absoluteDir = path.join(repo, relativeDir)
    let entries: import("node:fs").Dirent[]
    try {
      entries = await fs.readdir(absoluteDir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (entry.name === ".git") continue
      const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name
      if (entry.name.startsWith(".")) {
        if (entry.name.startsWith(".folio-tmp-")) {
          tempFiles.push(relative)
        }
        continue
      }
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        stack.push(relative)
        continue
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        mdFiles.push(relative)
      }
    }
  }
  return { mdFiles: mdFiles.sort(), tempFiles: tempFiles.sort() }
}

async function main() {
  const { config, databasePath, workspaceRepoDir } = await import("@/server/config")
  const { closeDb, getDb } = await import("@/server/db/client")
  const {
    getDocument,
    getItemByPathKey,
    listPendingIntents,
    listWorkspaceItems,
    listWorkspaces,
  } = await import("@/server/db/repo")
  const {
    hashContent,
    lastTouchRevision,
    readWorkingFile,
    statusPorcelain,
  } = await import("@/server/documents/git")

  const dbPath = databasePath()
  const db = getDb()

  const integrityRows = db.prepare("PRAGMA integrity_check").all() as Array<{
    integrity_check: string
  }>
  const integrityMessages = integrityRows.map((row) => row.integrity_check)
  const sqliteIntegrityOk =
    integrityMessages.length === 1 && integrityMessages[0] === "ok"

  const pendingIntents = listPendingIntents().map((intent) => ({
    id: intent.id,
    requestId: intent.request_id,
    itemId: intent.item_id,
    path: intent.path,
    actorType: intent.actor_type,
    source: intent.source,
    baseRevision: intent.base_revision,
    createdAt: intent.created_at,
  }))

  const pendingWriteRequests = (
    db
      .prepare("SELECT COUNT(*) AS count FROM write_requests WHERE status = 'pending'")
      .get() as { count: number }
  ).count

  const documentCount = (
    db.prepare("SELECT COUNT(*) AS count FROM documents").get() as { count: number }
  ).count

  let ftsCount = 0
  let ftsMissing = 0
  let ftsOrphaned = 0
  let ftsError: string | null = null
  try {
    ftsCount = (
      db.prepare("SELECT COUNT(*) AS count FROM documents_fts").get() as { count: number }
    ).count
    ftsMissing = (
      db
        .prepare(
          `SELECT COUNT(*) AS count
           FROM documents d
           WHERE NOT EXISTS (SELECT 1 FROM documents_fts f WHERE f.item_id = d.item_id)`
        )
        .get() as { count: number }
    ).count
    ftsOrphaned = (
      db
        .prepare(
          `SELECT COUNT(*) AS count
           FROM documents_fts f
           WHERE NOT EXISTS (SELECT 1 FROM documents d WHERE d.item_id = f.item_id)`
        )
        .get() as { count: number }
    ).count
  } catch (error) {
    ftsError = error instanceof Error ? error.message : String(error)
  }

  const ftsInSync = !ftsError && ftsMissing === 0 && ftsOrphaned === 0 && ftsCount === documentCount

  const workspaceReports = []
  for (const workspace of listWorkspaces()) {
    const repo = workspaceRepoDir(workspace.id)
    const { mdFiles, tempFiles } = await walkWorkspaceFiles(repo)
    const dirtyFiles = (await statusPorcelain(repo).catch(() => [])).map((entry) => ({
      status: entry.status.trim(),
      path: entry.path,
    }))

    const missingInDb: string[] = []
    const revisionMismatches: Array<{
      path: string
      dbRevision: string | null
      gitRevision: string | null
    }> = []
    const hashMismatches: string[] = []

    for (const relativePath of mdFiles) {
      const item = getItemByPathKey(workspace.id, relativePath.normalize("NFC").toLowerCase())
      if (!item || item.kind !== "document") {
        missingInDb.push(relativePath)
        continue
      }
      const doc = getDocument(item.id)
      const gitRevision = await lastTouchRevision(repo, relativePath).catch(() => null)
      const content = await readWorkingFile(repo, relativePath)
      const diskHash = content !== null ? hashContent(content) : null
      if (!doc || doc.current_revision !== gitRevision) {
        revisionMismatches.push({
          path: relativePath,
          dbRevision: doc?.current_revision ?? null,
          gitRevision,
        })
      }
      if (!doc || (diskHash !== null && doc.content_hash !== diskHash)) {
        hashMismatches.push(relativePath)
      }
    }

    const dbDocItems = listWorkspaceItems(workspace.id).filter((item) => item.kind === "document")
    const diskSet = new Set(mdFiles.map((file) => file.normalize("NFC").toLowerCase()))
    const missingOnDisk = dbDocItems
      .filter((item) => !diskSet.has(item.path_key))
      .map((item) => item.path)

    workspaceReports.push({
      id: workspace.id,
      slug: workspace.slug,
      mdFiles: mdFiles.length,
      dirtyFiles,
      tempFiles,
      missingInDb,
      missingOnDisk,
      revisionMismatches,
      hashMismatches,
    })
  }

  const allWorkspacesClean = workspaceReports.every(
    (ws) =>
      ws.dirtyFiles.length === 0 &&
      ws.tempFiles.length === 0 &&
      ws.missingInDb.length === 0 &&
      ws.missingOnDisk.length === 0 &&
      ws.revisionMismatches.length === 0 &&
      ws.hashMismatches.length === 0
  )

  const healthy =
    sqliteIntegrityOk &&
    pendingIntents.length === 0 &&
    pendingWriteRequests === 0 &&
    ftsInSync &&
    allWorkspacesClean

  closeDb()

  console.log(
    JSON.stringify(
      {
        healthy,
        dataDir: config.dataDir,
        database: dbPath,
        sqliteIntegrity: sqliteIntegrityOk ? "ok" : integrityMessages,
        pendingIntentsCount: pendingIntents.length,
        pendingIntents,
        pendingWriteRequests,
        fts: {
          documentCount,
          ftsCount,
          missing: ftsMissing,
          orphaned: ftsOrphaned,
          inSync: ftsInSync,
          ...(ftsError ? { error: ftsError } : {}),
        },
        workspaces: workspaceReports,
      },
      null,
      2
    )
  )

  if (!healthy) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
