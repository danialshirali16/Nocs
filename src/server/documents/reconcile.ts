import { promises as fs, readFileSync } from "node:fs"
import path from "node:path"
import { randomUUID } from "node:crypto"

import { workspaceRepoDir } from "@/server/config"
import { getDb, tx } from "@/server/db/client"
import {
  bumpSearchGeneration,
  deleteIntent,
  deleteIntentsByRequest,
  deletePendingWriteRequestsByKey,
  findPendingIntentForPath,
  finishPendingWriteRequestsByKey,
  getDocument,
  getItem,
  getItemByPathKey,
  getUserById,
  insertItem,
  listChildren,
  listPendingIntents,
  listWorkspaceItems,
  listWorkspaces,
  upsertDocument,
  type ItemRow,
} from "@/server/db/repo"
import {
  authorFor,
  commitWorkingTree,
  findCommitByRequest,
  hashContent,
  initRepo,
  lastTouchRevision,
  readWorkingFile,
  revisionInfo,
  statusPorcelain,
} from "@/server/documents/git"
import {
  documentTitleFromName,
  joinPath,
  normalizeName,
  pathKeyFor,
  titleFromMarkdown,
} from "@/server/documents/paths"
import { normalizeSearchText } from "@/server/search/index"

const SYSTEM_AUTHOR = { name: "Folio Recovery", email: "system@mdspace.local" }

function rootItem(workspaceId: string): ItemRow | undefined {
  return listChildren(workspaceId, null).find((item) => item.kind === "folder" && item.parent_id === null)
}

function ensureFolderChain(workspaceId: string, segments: string[]): ItemRow {
  const root = rootItem(workspaceId)
  if (!root) throw new Error(`Workspace ${workspaceId} has no root folder`)
  let parent = root
  let displayPath = ""
  for (const segment of segments) {
    displayPath = joinPath(displayPath, segment)
    const key = displayPath.normalize("NFC").toLowerCase()
    let item = getItemByPathKey(workspaceId, key)
    if (!item) {
      const id = randomUUID()
      insertItem({
        id,
        workspaceId,
        parentId: parent.id,
        kind: "folder",
        name: segment,
        path: displayPath,
        pathKey: key,
      })
      item = getItem(id) as ItemRow
    }
    if (item.kind !== "folder") throw new Error(`Path conflict at ${displayPath}`)
    parent = item
  }
  return parent
}

function ensureDocumentItem(
  workspaceId: string,
  relativePath: string,
  preferredId?: string | null
): ItemRow | undefined {
  const segments = relativePath.split("/")
  const filename = segments.pop()
  if (!filename) return undefined
  const key = relativePath.normalize("NFC").toLowerCase()
  const existing = getItemByPathKey(workspaceId, key)
  if (existing) return existing.kind === "document" ? existing : undefined
  const parent = ensureFolderChain(workspaceId, segments)
  const { name } = normalizeName(filename, "document")
  const id = preferredId && !getItem(preferredId) ? preferredId : randomUUID()
  insertItem({
    id,
    workspaceId,
    parentId: parent.id,
    kind: "document",
    name,
    path: relativePath,
    pathKey: key,
  })
  return getItem(id)
}

async function walkRepo(repo: string): Promise<string[]> {
  const results: string[] = []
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
      if (entry.name.startsWith(".")) {
        if (entry.name.startsWith(".folio-tmp-")) {
          await fs.rm(path.join(/* turbopackIgnore: true */ absoluteDir, entry.name), {
            force: true,
          })
        }
        continue
      }
      const relative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        stack.push(relative)
        continue
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        results.push(relative)
      }
    }
  }
  return results.sort()
}

function trailersBody(input: {
  itemId: string | null
  actorId: string
  actorType: string
  source: string
  tokenId?: string | null
  requestId?: string | null
  contentHash: string
  baseRevision?: string | null
}): string {
  const lines = [
    `MdSpace-Document: ${input.itemId ?? ""}`,
    `MdSpace-Actor: ${input.actorId}`,
    `MdSpace-Actor-Type: ${input.actorType}`,
    `MdSpace-Source: ${input.source}`,
    `MdSpace-Content-SHA256: ${input.contentHash}`,
  ]
  if (input.tokenId) lines.push(`MdSpace-Token: ${input.tokenId}`)
  if (input.requestId) lines.push(`MdSpace-Request: ${input.requestId}`)
  if (input.baseRevision) lines.push(`MdSpace-Base-Revision: ${input.baseRevision}`)
  return lines.join("\n")
}

export async function reconcileWorkspace(workspaceId: string): Promise<{
  workspaceId: string
  imported: number
  repaired: number
  committed: number
}> {
  const repo = workspaceRepoDir(workspaceId)
  await initRepo(repo)
  const files = await walkRepo(repo)
  const status = new Map((await statusPorcelain(repo)).map((entry) => [entry.path, entry.status]))
  let imported = 0
  let repaired = 0
  let committed = 0

  for (const relativePath of files) {
    const content = await readWorkingFile(repo, relativePath)
    if (content === null) continue
    const hash = hashContent(content)
    const intent = findPendingIntentForPath(relativePath)
    const intentMatchesContent = Boolean(intent && intent.content_hash === hash)
    const isDirty = status.has(relativePath)
    const existed = Boolean(getItemByPathKey(workspaceId, relativePath.normalize("NFC").toLowerCase()))

    // If the item row is missing after a crash between git commit and SQLite insert,
    // recover the intended document UUID from the pending intent or the latest commit trailer.
    let preferredId: string | null = intent?.item_id ?? null
    if (!existed && !preferredId) {
      const existingRev = await lastTouchRevision(repo, relativePath)
      if (existingRev) {
        const info = await revisionInfo(repo, existingRev)
        if (info?.trailers.Document) preferredId = info.trailers.Document
      }
    }

    const existingItem = ensureDocumentItem(workspaceId, relativePath, preferredId)
    if (!existingItem) continue
    if (!existed) imported += 1

    let recoveredRevision: string | null = null
    if (isDirty) {
      const matchedIntent = intentMatchesContent ? intent : undefined
      const actor = matchedIntent ? getUserById(matchedIntent.actor_id) : null
      const author = matchedIntent
        ? authorFor(actor?.name ?? "Recovered write", matchedIntent.actor_id)
        : SYSTEM_AUTHOR
      const body = matchedIntent
        ? trailersBody({
            itemId: existingItem.id,
            actorId: matchedIntent.actor_id,
            actorType: matchedIntent.actor_type,
            source: matchedIntent.source,
            tokenId: matchedIntent.token_id,
            requestId: matchedIntent.request_id,
            contentHash: hash,
            baseRevision: matchedIntent.base_revision,
          })
        : trailersBody({
            itemId: existingItem.id,
            actorId: "system",
            actorType: "system",
            source: "recovery",
            contentHash: hash,
          })
      recoveredRevision = await commitWorkingTree(
        repo,
        relativePath,
        `Recover ${relativePath}`,
        body,
        author
      )
      if (recoveredRevision) committed += 1
    }

    const revision = recoveredRevision ?? (await lastTouchRevision(repo, relativePath)) ?? null
    const doc = getDocument(existingItem.id)
    if (!doc || doc.current_revision !== revision || doc.content_hash !== hash) {
      tx(() => {
        upsertDocument({
          itemId: existingItem.id,
          contentHash: hash,
          revision,
          size: Buffer.byteLength(content, "utf8"),
        })
        getDb()
          .prepare("DELETE FROM documents_fts WHERE item_id = ?")
          .run(existingItem.id)
        getDb()
          .prepare("INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)")
          .run(
            existingItem.id,
            workspaceId,
            normalizeSearchText(
              titleFromMarkdown(content, documentTitleFromName(existingItem.name))
            ),
            normalizeSearchText(content)
          )
        bumpSearchGeneration()
      })
      repaired += 1
    }

    if (intent) {
      const committedIntent =
        intentMatchesContent && revision
          ? revision
          : (await findCommitByRequest(repo, intent.request_id))?.revision ?? null
      tx(() => {
        if (intent.idempotency_key && intent.request_hash) {
          if (committedIntent) {
            const response =
              intent.base_revision === null
                ? {
                    documentId: existingItem.id,
                    revision: committedIntent,
                    title: documentTitleFromName(existingItem.name),
                  }
                : { revision: committedIntent, unchanged: false }
            finishPendingWriteRequestsByKey(intent.idempotency_key, intent.request_hash, response)
          } else {
            deletePendingWriteRequestsByKey(intent.idempotency_key, intent.request_hash)
          }
        }
        deleteIntentsByRequest(intent.request_id)
      })
    }
  }

  // Clean up any remaining orphaned pending intents for this workspace whose writes
  // crashed before touching disk (no working-tree file and no commit for requestId).
  for (const intent of listPendingIntents()) {
    const item = intent.item_id ? getItem(intent.item_id) : undefined
    const pathKey = intent.path ? intent.path.normalize("NFC").toLowerCase() : null
    const itemByPath = pathKey ? getItemByPathKey(workspaceId, pathKey) : undefined
    const belongsToWorkspace =
      (item && item.workspace_id === workspaceId) ||
      Boolean(itemByPath) ||
      (!item && intent.path && files.includes(intent.path))
    if (!belongsToWorkspace) continue

    const committed = await findCommitByRequest(repo, intent.request_id)
    if (!committed) {
      tx(() => {
        if (intent.idempotency_key && intent.request_hash) {
          deletePendingWriteRequestsByKey(intent.idempotency_key, intent.request_hash)
        }
        deleteIntent(intent.id)
      })
    }
  }

  return { workspaceId, imported, repaired, committed }
}

export function rebuildSearchIndex(): { documents: number } {
  const db = getDb()
  let documents = 0
  tx(() => {
    db.prepare("DELETE FROM documents_fts").run()
    const rows = db
      .prepare(
        `SELECT i.id, i.workspace_id, i.name, i.path
         FROM items i JOIN documents d ON d.item_id = i.id
         WHERE i.kind = 'document'`
      )
      .all() as Array<{ id: string; workspace_id: string; name: string; path: string }>
    for (const row of rows) {
      const absolute = path.join(workspaceRepoDir(row.workspace_id), row.path)
      let content = ""
      try {
        content = readFileSync(absolute, "utf8")
      } catch {
        content = ""
      }
      db.prepare(
        "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
      ).run(
        row.id,
        row.workspace_id,
        normalizeSearchText(titleFromMarkdown(content, row.name.replace(/\.md$/i, ""))),
        normalizeSearchText(content)
      )
      documents += 1
    }
    bumpSearchGeneration()
  })
  const integrity = db.prepare("PRAGMA integrity_check").all() as Array<{ integrity_check: string }>
  const status = integrity[0]?.integrity_check ?? "unknown"
  if (status !== "ok") throw new Error(`SQLite integrity check failed: ${status}`)
  return { documents }
}

export function ensureSearchIndexReady(): boolean {
  const db = getDb()
  const hasDocsRow = db.prepare("SELECT EXISTS(SELECT 1 FROM documents) AS present").get() as {
    present: number
  }
  if (!hasDocsRow?.present) return false

  let needsRebuild = false
  try {
    const hasFtsRow = db
      .prepare("SELECT EXISTS(SELECT 1 FROM documents_fts) AS present")
      .get() as { present: number }
    if (!hasFtsRow?.present) needsRebuild = true
  } catch {
    needsRebuild = true
  }

  if (needsRebuild) {
    rebuildSearchIndex()
    return true
  }
  return false
}

export async function reconcileAll(): Promise<{
  workspaces: number
  imported: number
  repaired: number
  committed: number
  documents: number
}> {
  const workspaces = listWorkspaces()
  const results = []
  for (const workspace of workspaces) {
    try {
      results.push(await reconcileWorkspace(workspace.id))
    } catch (error) {
      console.error(`[folio] reconcile failed for workspace ${workspace.id}`, error)
    }
  }

  // Clean up any orphaned pending intents from creates that crashed before writing to disk.
  for (const intent of listPendingIntents()) {
    let foundCommit = false
    for (const workspace of workspaces) {
      const repo = workspaceRepoDir(workspace.id)
      if (await findCommitByRequest(repo, intent.request_id)) {
        foundCommit = true
        break
      }
    }
    if (!foundCommit) {
      tx(() => {
        if (intent.idempotency_key && intent.request_hash) {
          deletePendingWriteRequestsByKey(intent.idempotency_key, intent.request_hash)
        }
        deleteIntent(intent.id)
      })
    }
  }

  const indexed = rebuildSearchIndex()
  return {
    workspaces: results.length,
    imported: results.reduce((sum, item) => sum + item.imported, 0),
    repaired: results.reduce((sum, item) => sum + item.repaired, 0),
    committed: results.reduce((sum, item) => sum + item.committed, 0),
    documents: indexed.documents,
  }
}

export async function reindexAll(): Promise<ReturnType<typeof reconcileAll>> {
  return reconcileAll()
}

export async function pendingIntents(): Promise<number> {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM write_intents WHERE status = 'pending'").get() as {
    count: number
  }
  return row.count
}

export function workspaceItems(workspaceId: string): ItemRow[] {
  return listWorkspaceItems(workspaceId)
}

export function documentExists(workspaceId: string, relativePath: string): boolean {
  return Boolean(getItemByPathKey(workspaceId, pathKeyFor("", relativePath)))
}
