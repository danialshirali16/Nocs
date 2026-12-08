import { randomUUID } from "node:crypto"
import { promises as fs } from "node:fs"
import path from "node:path"
import { beforeAll, describe, expect, test } from "vitest"

import { workspaceRepoDir } from "@/server/config"
import { getItemByPathKey } from "@/server/db/repo"
import {
  createDocument,
  documentHistory,
  readDocument,
  restoreDocument,
  updateDocument,
} from "@/server/documents/service"
import { reconcileWorkspace } from "@/server/documents/reconcile"
import { lastTouchRevision } from "@/server/documents/git"
import { ConflictError } from "@/server/errors"
import {
  agentActor,
  demoActor,
  demoItem,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

const EDITOR = "editor@folio.local"

function uniqueName(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}.md`
}

function folderId(): string {
  return demoItem("release notes").id
}

beforeAll(() => {
  seedDemoData()
})

describe("document service", () => {
  test("create writes a real file and a Git revision with author and source", async () => {
    const editor = demoActor(EDITOR)
    const filename = uniqueName("service-create")
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename,
      markdown: "# Service create\n\nInitial body.\n",
    })
    const item = getItemByPathKey(demoWorkspace().id, `release notes/${filename}`)
    expect(item).toBeTruthy()
    const onDisk = await fs.readFile(
      path.join(workspaceRepoDir(demoWorkspace().id), item!.path),
      "utf8"
    )
    expect(onDisk).toContain("Initial body.")
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions[0]?.authorName).toBe("Mei Chen")
    expect(history.revisions[0]?.source).toBe("web")
    expect(history.revisions[0]?.revision).toBe(created.revision)
  })

  test("an agent update records the MCP source and agent authorship", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-agent"),
      markdown: "# Agent target\n",
    })
    const updated = await updateDocument(agentActor(), {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Agent target\n\nWritten by the agent.\n",
    })
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions[0]?.revision).toBe(updated.revision)
    expect(history.revisions[0]?.source).toBe("mcp")
    expect(history.revisions[0]?.actorType).toBe("agent")
    expect(history.revisions[0]?.tokenId).toBe("test-agent-token")
  })

  test("a stale baseRevision conflicts and preserves the committed content", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-conflict"),
      markdown: "# Conflict\n\nBase.\n",
    })
    const first = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Conflict\n\nCommitted first.\n",
    })
    await expect(
      updateDocument(editor, {
        documentId: created.documentId,
        baseRevision: created.revision,
        markdown: "# Conflict\n\nStale second.\n",
      })
    ).rejects.toBeInstanceOf(ConflictError)
    const after = await readDocument(editor, created.documentId)
    expect(after.content).toContain("Committed first.")
    expect(after.content).not.toContain("Stale second.")
    expect(after.revision).toBe(first.revision)
  })

  test("an idempotent retry returns the original revision without a new commit", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-idempotent"),
      markdown: "# Idempotent\n",
    })
    const key = `idem-${randomUUID()}`
    const first = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Idempotent\n\nOnce.\n",
      idempotencyKey: key,
    })
    const retry = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Idempotent\n\nOnce.\n",
      idempotencyKey: key,
    })
    expect(retry.revision).toBe(first.revision)
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions).toHaveLength(2)
  })

  test("a no-op save returns the current revision without committing", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-noop"),
      markdown: "# No-op\n\nSame body.\n",
    })
    const result = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# No-op\n\nSame body.\n",
    })
    expect(result.unchanged).toBe(true)
    expect(result.revision).toBe(created.revision)
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions).toHaveLength(1)
  })

  test("restore creates a new revision and records the restored revision", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-restore"),
      markdown: "# Restore\n\nVersion one.\n",
    })
    const second = await updateDocument(editor, {
      documentId: created.documentId,
      baseRevision: created.revision,
      markdown: "# Restore\n\nVersion two.\n",
    })
    const restored = await restoreDocument(editor, {
      documentId: created.documentId,
      targetRevision: created.revision,
      baseRevision: second.revision,
    })
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions).toHaveLength(3)
    expect(history.revisions[0]?.revision).toBe(restored.revision)
    expect(history.revisions[0]?.restoreOf).toBe(created.revision)
    const content = await readDocument(editor, created.documentId)
    expect(content.content).toContain("Version one.")
  })

  test("two updates on one baseRevision yield one commit and one conflict", async () => {
    const editor = demoActor(EDITOR)
    const created = await createDocument(editor, {
      folderId: folderId(),
      filename: uniqueName("service-race"),
      markdown: "# Race\n",
    })
    const results = await Promise.allSettled([
      updateDocument(editor, {
        documentId: created.documentId,
        baseRevision: created.revision,
        markdown: "# Race\n\nWriter A.\n",
      }),
      updateDocument(editor, {
        documentId: created.documentId,
        baseRevision: created.revision,
        markdown: "# Race\n\nWriter B.\n",
      }),
    ])
    const fulfilled = results.filter((result) => result.status === "fulfilled")
    const rejected = results.filter((result) => result.status === "rejected")
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError)
    const history = await documentHistory(editor, created.documentId)
    expect(history.revisions).toHaveLength(2)
  })

  test("reconciliation imports and commits a file written outside the app", async () => {
    const workspace = demoWorkspace()
    const repo = workspaceRepoDir(workspace.id)
    const relative = `Release Notes/external-${randomUUID().slice(0, 8)}.md`
    await fs.mkdir(path.join(repo, "Release Notes"), { recursive: true })
    await fs.writeFile(path.join(repo, relative), "# External\n\nWritten on disk.\n", "utf8")
    await reconcileWorkspace(workspace.id)
    const item = getItemByPathKey(workspace.id, relative.toLowerCase())
    expect(item).toBeTruthy()
    const revision = await lastTouchRevision(repo, relative)
    expect(revision).toBeTruthy()
    const history = await documentHistory(demoActor(EDITOR), item!.id)
    expect(history.revisions.length).toBeGreaterThan(0)
  })
})
