import { createHash, randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"
import { beforeAll, describe, expect, test } from "vitest"

import { workspaceRepoDir } from "@/server/config"
import { getDb } from "@/server/db/client"
import {
  beginWriteRequest,
  getDocument,
  getItem,
  getItemByPathKey,
  getWriteRequest,
  insertWriteIntent,
} from "@/server/db/repo"
import {
  createDocument,
  documentHistory,
  readDocument,
  restoreDocument,
  searchDocuments,
  updateDocument,
} from "@/server/documents/service"
import {
  authorFor,
  commitFile,
  hashContent,
  lastTouchRevision,
} from "@/server/documents/git"
import {
  pendingIntents,
  reconcileAll,
  reconcileWorkspace,
} from "@/server/documents/reconcile"
import { clearSearchIndex } from "@/server/search/index"
import {
  resetStartupReconcileState,
  runStartupReconciliation,
} from "@/server/startup"
import {
  agentActor,
  demoActor,
  demoItem,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

const EDITOR = "editor@folio.local"

function computeRequestIdentity(
  actor: ReturnType<typeof demoActor>,
  operation: string,
  payload: Record<string, unknown>,
  idempotencyKey: string
) {
  const scopeId = actor.tokenId ? `token:${actor.tokenId}` : `user:${actor.userId}`
  const requestHash = createHash("sha256")
    .update(JSON.stringify({ operation, ...payload }))
    .digest("hex")
  const requestId = createHash("sha256")
    .update(`${scopeId}\u0000${idempotencyKey}\u0000${requestHash}`)
    .digest("hex")
    .slice(0, 32)
  return { scopeId, key: idempotencyKey, requestHash, requestId }
}

beforeAll(() => {
  seedDemoData()
})

describe("startup reconciliation, FTS self-healing, and crash recovery", () => {
  test("startup reconciliation automatically rebuilds a wiped FTS index", async () => {
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const marker = `startupfts${Date.now()}`

    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `fts-startup-${marker}.md`,
      markdown: `# Startup FTS ${marker}\n\nRecoverable search term ${marker}.\n`,
    })

    // Wipe FTS table completely to simulate restarting with an empty search index.
    clearSearchIndex()
    const emptyCount = (
      getDb().prepare("SELECT COUNT(*) AS c FROM documents_fts").get() as { c: number }
    ).c
    expect(emptyCount).toBe(0)

    // Simulate server startup instrumentation hook.
    resetStartupReconcileState()
    const status = await runStartupReconciliation()
    expect(status.ran).toBe(true)
    expect(status.documents).toBeGreaterThan(0)

    const rebuiltCount = (
      getDb().prepare("SELECT COUNT(*) AS c FROM documents_fts").get() as { c: number }
    ).c
    expect(rebuiltCount).toBeGreaterThan(0)

    const found = searchDocuments(editor, workspace.id, { query: marker, includeCount: true })
    expect(found.count).toBe(1)
    expect(found.results[0]?.documentId).toBe(created.documentId)
  })

  test("search self-heals automatically if documents_fts is cleared at runtime", async () => {
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const marker = `runtimefts${Date.now()}`

    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `fts-runtime-${marker}.md`,
      markdown: `# Runtime FTS ${marker}\n\nSelf-healing search ${marker}.\n`,
    })

    clearSearchIndex()
    const found = searchDocuments(editor, workspace.id, { query: marker, includeCount: true })
    expect(found.count).toBe(1)
    expect(found.results[0]?.documentId).toBe(created.documentId)
  })

  test("crash 1: interrupted after intent/write_request before disk write cleans up and preserves prior revision", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `crash-before-disk-${randomUUID().slice(0, 8)}.md`,
      markdown: "# Crash 1\n\nOriginal intact body.\n",
    })
    const item = getItem(created.documentId)!
    const newBody = "# Crash 1\n\nNever reached disk.\n"
    const key = `crash1-${randomUUID()}`
    const identity = computeRequestIdentity(
      editor,
      "update",
      { documentId: item.id, baseRevision: created.revision, hash: hashContent(newBody) },
      key
    )

    // Simulate crash right after recording intent + pending write_request, before touching disk.
    insertWriteIntent({
      id: randomUUID(),
      requestId: identity.requestId,
      actorId: editor.userId,
      actorType: "user",
      source: "web",
      itemId: item.id,
      path: item.path,
      baseRevision: created.revision,
      contentHash: hashContent(newBody),
      idempotencyKey: key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, key, identity.requestHash)
    expect(await pendingIntents()).toBeGreaterThan(0)

    await reconcileAll()
    expect(await pendingIntents()).toBe(0)
    expect(getWriteRequest(identity.scopeId, key)).toBeUndefined()

    const docAfter = await readDocument(editor, item.id)
    expect(docAfter.revision).toBe(created.revision)
    expect(docAfter.content).toContain("Original intact body.")

    // A subsequent retry succeeds cleanly and leaves exactly 2 revisions.
    const retried = await updateDocument(editor, {
      documentId: item.id,
      baseRevision: created.revision,
      markdown: newBody,
      idempotencyKey: key,
    })
    expect(retried.unchanged).toBe(false)
    const history = await documentHistory(editor, item.id)
    expect(history.revisions).toHaveLength(2)
  })

  test("crash 2a: interrupted after .md write before git commit recovers cleanly on idempotent retry", async () => {
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const repo = workspaceRepoDir(workspace.id)
    const marker = `crash2a${Date.now()}`
    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `crash-disk-retry-${marker}.md`,
      markdown: `# Crash 2A\n\nBase content.\n`,
    })
    const item = getItem(created.documentId)!
    const nextMarkdown = `# Crash 2A\n\nRecovered via retry ${marker}.\n`
    const key = `crash2a-${randomUUID()}`
    const identity = computeRequestIdentity(
      editor,
      "update",
      { documentId: item.id, baseRevision: created.revision, hash: hashContent(nextMarkdown) },
      key
    )

    // Simulate crash after atomic file write + pending intent, BEFORE git commit.
    insertWriteIntent({
      id: randomUUID(),
      requestId: identity.requestId,
      actorId: editor.userId,
      actorType: "user",
      source: "web",
      itemId: item.id,
      path: item.path,
      baseRevision: created.revision,
      contentHash: hashContent(nextMarkdown),
      idempotencyKey: key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, key, identity.requestHash)
    await fs.writeFile(path.join(repo, item.path), nextMarkdown, "utf8")

    // Client retries with the same baseRevision and idempotencyKey before any restart.
    const retried = await updateDocument(editor, {
      documentId: item.id,
      baseRevision: created.revision,
      markdown: nextMarkdown,
      idempotencyKey: key,
    })
    expect(retried.unchanged).toBe(false)
    expect(retried.revision).not.toBe(created.revision)
    expect(await lastTouchRevision(repo, item.path)).toBe(retried.revision)
    expect(getDocument(item.id)?.current_revision).toBe(retried.revision)
    expect(await pendingIntents()).toBe(0)

    const found = searchDocuments(editor, workspace.id, { query: marker })
    expect(found.results.some((r) => r.documentId === item.id)).toBe(true)

    const history = await documentHistory(editor, item.id)
    expect(history.revisions).toHaveLength(2)
  })

  test("crash 2b: interrupted after .md write before git commit recovers on startup with verified actor trailers, and retry is idempotent", async () => {
    const agent = agentActor()
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const repo = workspaceRepoDir(workspace.id)
    const marker = `crash2b${Date.now()}`
    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `crash-disk-startup-${marker}.md`,
      markdown: "# Crash 2B\n\nBase content.\n",
    })
    const item = getItem(created.documentId)!
    const nextMarkdown = `# Crash 2B\n\nAgent recovered on startup ${marker}.\n`
    const key = `crash2b-${randomUUID()}`
    const identity = computeRequestIdentity(
      agent,
      "update",
      { documentId: item.id, baseRevision: created.revision, hash: hashContent(nextMarkdown) },
      key
    )

    // Simulate crash after writing the agent's file + leaving a temp file, before git commit.
    insertWriteIntent({
      id: randomUUID(),
      requestId: identity.requestId,
      actorId: agent.userId,
      actorType: "agent",
      source: "mcp",
      tokenId: agent.tokenId ?? null,
      itemId: item.id,
      path: item.path,
      baseRevision: created.revision,
      contentHash: hashContent(nextMarkdown),
      idempotencyKey: key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, key, identity.requestHash)
    await fs.writeFile(path.join(repo, item.path), nextMarkdown, "utf8")
    const orphanTmp = path.join(repo, path.dirname(item.path), ".folio-tmp-orphaned")
    await fs.writeFile(orphanTmp, "partial", "utf8")

    // Startup reconciliation commits with the verified agent attribution & cleans up temp file.
    const summary = await reconcileWorkspace(workspace.id)
    expect(summary.committed).toBeGreaterThanOrEqual(1)
    expect(await pendingIntents()).toBe(0)
    await expect(fs.access(orphanTmp)).rejects.toThrow()

    const history = await documentHistory(editor, item.id)
    expect(history.revisions).toHaveLength(2)
    expect(history.revisions[0]?.actorType).toBe("agent")
    expect(history.revisions[0]?.source).toBe("mcp")
    expect(history.revisions[0]?.tokenId).toBe("test-agent-token")

    // Client retrying with the same idempotencyKey receives the exact recovered revision without a 3rd commit.
    const retryAfterRecovery = await updateDocument(agent, {
      documentId: item.id,
      baseRevision: created.revision,
      markdown: nextMarkdown,
      idempotencyKey: key,
    })
    expect(retryAfterRecovery.revision).toBe(history.revisions[0]?.revision)
    const historyAfterRetry = await documentHistory(editor, item.id)
    expect(historyAfterRetry.revisions).toHaveLength(2)
  })

  test("crash 3: interrupted after git commit before SQLite insert recovers exact documentId on retry and startup", async () => {
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const repo = workspaceRepoDir(workspace.id)
    const folder = demoItem("release notes")
    const marker = `crash3${Date.now()}`
    const filename = `crash-post-commit-${marker}.md`
    const relativePath = `${folder.path}/${filename}`
    const markdown = `# Crash 3 ${marker}\n\nCommitted before SQLite row.\n`
    const key = `crash3-${randomUUID()}`
    const intendedDocId = randomUUID()
    const identity = computeRequestIdentity(
      editor,
      "create",
      { folderId: folder.id, name: filename, hash: hashContent(markdown) },
      key
    )

    // Simulate crash right after git commit succeeded, before items/documents/documents_fts were written.
    insertWriteIntent({
      id: randomUUID(),
      requestId: identity.requestId,
      actorId: editor.userId,
      actorType: "user",
      source: "web",
      itemId: intendedDocId,
      path: relativePath,
      baseRevision: null,
      contentHash: hashContent(markdown),
      idempotencyKey: key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, key, identity.requestHash)
    const committedRev = await commitFile(repo, {
      relativePath,
      content: markdown,
      subject: `Create ${relativePath}`,
      author: authorFor(editor.user.name, editor.userId),
      trailers: {
        Document: intendedDocId,
        Actor: editor.userId,
        "Actor-Type": "user",
        Source: "web",
        Request: identity.requestId,
        "Content-SHA256": hashContent(markdown),
        "Base-Revision": "",
      },
    })

    // Confirm SQLite does not yet have the item or document row.
    expect(getItem(intendedDocId)).toBeUndefined()
    expect(getItemByPathKey(workspace.id, relativePath.toLowerCase())).toBeUndefined()

    // Retrying createDocument with the same idempotencyKey must NOT create a duplicate commit,
    // must materialize items + documents + FTS with the exact intendedDocId, and clear pending intents.
    const retried = await createDocument(editor, {
      folderId: folder.id,
      filename,
      markdown,
      idempotencyKey: key,
    })
    expect(retried.documentId).toBe(intendedDocId)
    expect(retried.revision).toBe(committedRev)
    expect(getItem(intendedDocId)).toBeTruthy()
    expect(getDocument(intendedDocId)?.current_revision).toBe(committedRev)
    expect(await pendingIntents()).toBe(0)

    const found = searchDocuments(editor, workspace.id, { query: marker })
    expect(found.results.some((r) => r.documentId === intendedDocId)).toBe(true)

    const history = await documentHistory(editor, intendedDocId)
    expect(history.revisions).toHaveLength(1)
  })

  test("crash 4: interrupted restore after git commit before SQLite update recovers cleanly on retry", async () => {
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const repo = workspaceRepoDir(workspace.id)
    const marker = `crash4${Date.now()}`
    const v1Body = `# Crash 4\n\nRestored body ${marker}.\n`
    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `crash-restore-${marker}.md`,
      markdown: v1Body,
    })
    const v2 = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Crash 4\n\nNewer body that will be rolled back.\n",
    })
    const item = getItem(created.documentId)!
    const key = `crash4-${randomUUID()}`
    const identity = computeRequestIdentity(
      editor,
      "restore",
      {
        documentId: item.id,
        targetRevision: created.revision,
        baseRevision: v2.revision,
        hash: hashContent(v1Body),
      },
      key
    )

    // Simulate restore git commit succeeding before SQLite metadata/FTS updated.
    insertWriteIntent({
      id: randomUUID(),
      requestId: identity.requestId,
      actorId: editor.userId,
      actorType: "user",
      source: "web",
      itemId: item.id,
      path: item.path,
      baseRevision: v2.revision,
      contentHash: hashContent(v1Body),
      idempotencyKey: key,
      requestHash: identity.requestHash,
    })
    beginWriteRequest(identity.scopeId, key, identity.requestHash)
    const committedRestore = await commitFile(repo, {
      relativePath: item.path,
      content: v1Body,
      subject: `Restore ${created.revision.slice(0, 8)} of ${item.path}`,
      author: authorFor(editor.user.name, editor.userId),
      trailers: {
        Document: item.id,
        Actor: editor.userId,
        "Actor-Type": "user",
        Source: "web",
        Request: identity.requestId,
        "Content-SHA256": hashContent(v1Body),
        "Base-Revision": v2.revision,
        "Restore-Of": created.revision,
      },
    })

    // DB still points to v2; retrying restore reconciles DB + FTS without creating a 4th commit.
    expect(getDocument(item.id)?.current_revision).toBe(v2.revision)
    const retried = await restoreDocument(editor, {
      documentId: item.id,
      targetRevision: created.revision,
      baseRevision: v2.revision,
      idempotencyKey: key,
    })
    expect(retried.revision).toBe(committedRestore)
    expect(getDocument(item.id)?.current_revision).toBe(committedRestore)
    expect(await pendingIntents()).toBe(0)

    const history = await documentHistory(editor, item.id)
    expect(history.revisions).toHaveLength(3)
    expect(history.revisions[0]?.restoreOf).toBe(created.revision)
  })
})
