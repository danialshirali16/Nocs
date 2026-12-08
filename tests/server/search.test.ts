import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, test } from "vitest"

import { addAclRule, removeAclRule, setInheritance } from "@/server/acl/manage"
import { getDb } from "@/server/db/client"
import {
  addGroupMember,
  createWorkspace,
  insertItem,
  removeGroupMember,
} from "@/server/db/repo"
import {
  createDocument,
  documentDiff,
  documentHistory,
  folderDocumentAuthors,
  listFolder,
  readDocument,
  readDocumentAtRevision,
  restoreDocument,
  searchDocuments,
  updateDocument,
} from "@/server/documents/service"
import { AppError, publicError } from "@/server/errors"
import {
  demoActor,
  demoGroup,
  demoItem,
  demoUser,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

const ADMIN = "admin@folio.local"
const READER = "reader@folio.local"
const HR = "hr@folio.local"
const EDITOR = "editor@folio.local"

beforeAll(() => {
  seedDemoData()
})

async function capturePublicError(fn: () => unknown | Promise<unknown>) {
  try {
    await fn()
    return null
  } catch (error) {
    return publicError(error)
  }
}

describe("search", () => {
  test("authorized results only, with authorized counts", () => {
    const reader = demoActor(READER)
    const workspace = demoWorkspace()
    const salary = searchDocuments(reader, workspace.id, {
      query: "salary",
      includeCount: true,
    })
    expect(salary.results).toHaveLength(0)
    expect(salary.count).toBe(0)
    expect(salary.countCapped).toBe(false)
    expect(salary.nextCursor).toBeUndefined()

    const hr = demoActor(HR)
    const hrSalary = searchDocuments(hr, workspace.id, { query: "salary", includeCount: true })
    expect(hrSalary.results.length).toBeGreaterThan(0)
    expect(hrSalary.results[0]?.title.toLowerCase()).toContain("salary bands")
  })

  test("Persian text is searchable", () => {
    const editor = demoActor(EDITOR)
    const results = searchDocuments(editor, demoWorkspace().id, {
      query: "یادداشت",
      includeCount: true,
    })
    expect(results.results.some((result) => result.title.includes("یادداشت"))).toBe(true)
  })

  test("cursor pagination returns distinct authorized pages", () => {
    const editor = demoActor(EDITOR)
    const first = searchDocuments(editor, demoWorkspace().id, {
      query: "release",
      limit: 1,
    })
    expect(first.results).toHaveLength(1)
    expect(first.nextCursor).toBeTruthy()
    const second = searchDocuments(editor, demoWorkspace().id, {
      query: "release",
      limit: 1,
      cursor: first.nextCursor,
    })
    expect(second.results).toHaveLength(1)
    expect(second.results[0]?.documentId).not.toBe(first.results[0]?.documentId)
  })

  test("a save is searchable immediately", async () => {
    const editor = demoActor(EDITOR)
    const marker = `zexp${Date.now()}`
    const created = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `search-${marker}.md`,
      markdown: `# Search ${marker}\n\nA unique token: ${marker}.\n`,
    })
    const results = searchDocuments(editor, demoWorkspace().id, { query: marker })
    expect(results.results.some((result) => result.documentId === created.documentId)).toBe(true)
  })

  test("hidden matches do not affect ranking, counts, pagination, or cursor values", async () => {
    const reader = demoActor(READER)
    const admin = demoActor(ADMIN)
    const hr = demoActor(HR)
    const workspace = demoWorkspace()
    const hrFolder = demoItem("hr")
    const hrEditRule = addAclRule(admin, hrFolder.id, {
      principalType: "user",
      principalId: hr.userId,
      capability: "edit",
      effect: "allow",
    })

    // Collect full paginated baseline for reader BEFORE adding hidden HR matches.
    const collectPages = () => {
      const pages: Array<ReturnType<typeof searchDocuments>> = []
      let cursor: string | undefined
      for (let i = 0; i < 10; i += 1) {
        const page = searchDocuments(reader, workspace.id, {
          query: "release",
          limit: 1,
          cursor,
          includeCount: true,
        })
        pages.push(page)
        if (!page.nextCursor) break
        cursor = page.nextCursor
      }
      return pages
    }

    const beforePages = collectPages()
    expect(beforePages.length).toBeGreaterThanOrEqual(2)
    const cursorBeforeHiddenWrites = beforePages[0]!.nextCursor!

    // Add real hidden HR documents + 2,500 bulk hidden FTS rows matching "release"
    // (exceeding the legacy 50-batch raw scan cap) to test IDF, offset, and cursor invariance.
    const hiddenDoc = await createDocument(hr, {
      folderId: hrFolder.id,
      filename: `hidden-release-${Date.now()}.md`,
      markdown: "# Release release release\n\nSecret HR release release planning.\n",
    })
    await updateDocument(hr, {
      documentId: hiddenDoc.documentId,
      baseRevision: hiddenDoc.revision,
      markdown: "# Release release release updated\n\nSecret HR release notes updated.\n",
    })

    const db = getDb()
    const insertedFakeHiddenIds: string[] = []
    db.exec("BEGIN IMMEDIATE")
    try {
      const insertFts = db.prepare(
        "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
      )
      for (let i = 0; i < 2500; i += 1) {
        const fakeId = randomUUID()
        insertedFakeHiddenIds.push(fakeId)
        insertFts.run(
          fakeId,
          workspace.id,
          `Hidden Release Bulk ${i}`,
          "release release release hidden confidential compensation"
        )
      }
      db.exec("COMMIT")
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }

    try {
      const afterPages = collectPages()
      // Exact bit-for-bit equality: results, order, snippets, counts, and cursor strings.
      expect(afterPages).toEqual(beforePages)

      // A cursor issued before hidden writes must remain valid and return the exact same next page.
      const resumed = searchDocuments(reader, workspace.id, {
        query: "release",
        limit: 1,
        cursor: cursorBeforeHiddenWrites,
        includeCount: true,
      })
      expect(resumed).toEqual(beforePages[1])
    } finally {
      db.exec("BEGIN IMMEDIATE")
      try {
        const del = db.prepare("DELETE FROM documents_fts WHERE item_id = ?")
        for (const id of insertedFakeHiddenIds) del.run(id)
        db.exec("COMMIT")
      } catch {
        db.exec("ROLLBACK")
      }
      removeAclRule(admin, hrEditRule.id)
    }
  })

  test("stale and duplicate FTS entries never leak unauthorized or duplicate results", async () => {
    const reader = demoActor(READER)
    const editor = demoActor(EDITOR)
    const workspace = demoWorkspace()
    const marker = `stale${Date.now()}`

    const visibleDoc = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `visible-${marker}.md`,
      markdown: `# Visible ${marker}\n\nAuthorized body ${marker}.\n`,
    })

    const db = getDb()
    const ghostId = randomUUID()
    const foreignWorkspaceId = randomUUID()
    const staleDupContent = `Stale duplicate ${marker}`
    db.prepare(
      "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
    ).run(ghostId, workspace.id, `Ghost ${marker}`, `Deleted doc body ${marker}`)
    db.prepare(
      "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
    ).run(visibleDoc.documentId, workspace.id, `Visible ${marker} Latest`, staleDupContent)
    db.prepare(
      "INSERT INTO documents_fts (item_id, workspace_id, title, content) VALUES (?, ?, ?, ?)"
    ).run(randomUUID(), foreignWorkspaceId, `Foreign ${marker}`, `Other workspace ${marker}`)

    try {
      const res = searchDocuments(reader, workspace.id, {
        query: marker,
        includeCount: true,
      })
      expect(res.count).toBe(1)
      expect(res.results).toHaveLength(1)
      expect(res.results[0]?.documentId).toBe(visibleDoc.documentId)
    } finally {
      db.prepare("DELETE FROM documents_fts WHERE item_id = ? OR workspace_id = ?").run(
        ghostId,
        foreignWorkspaceId
      )
      db.prepare("DELETE FROM documents_fts WHERE item_id = ? AND content = ?").run(
        visibleDoc.documentId,
        staleDupContent
      )
    }
  })

  test("group membership and ACL changes take effect immediately and expire stale cursors", async () => {
    const workspace = demoWorkspace()
    const admin = demoActor(ADMIN)
    const hr = demoActor(HR)
    const hrFolder = demoItem("hr")
    const hrGroup = demoGroup("hr-team")
    const readerUser = demoUser(READER)
    const marker = `aclchange${Date.now()}`

    const hrEditRule = addAclRule(admin, hrFolder.id, {
      principalType: "user",
      principalId: hr.userId,
      capability: "edit",
      effect: "allow",
    })
    try {
      await createDocument(hr, {
        folderId: hrFolder.id,
        filename: `hr-a-${marker}.md`,
        markdown: `# HR Alpha ${marker}\n\nConfidential ${marker}.\n`,
      })
      await createDocument(hr, {
        folderId: hrFolder.id,
        filename: `hr-b-${marker}.md`,
        markdown: `# HR Beta ${marker}\n\nConfidential ${marker}.\n`,
      })
    } finally {
      removeAclRule(admin, hrEditRule.id)
    }

    // Initially hidden from reader.
    const beforeGrant = searchDocuments(demoActor(READER), workspace.id, {
      query: marker,
      includeCount: true,
    })
    expect(beforeGrant.results).toHaveLength(0)
    expect(beforeGrant.count).toBe(0)
    expect(beforeGrant.nextCursor).toBeUndefined()

    // Grant HR group membership -> reader sees both documents and receives a page 1 cursor.
    addGroupMember(hrGroup.id, readerUser.id)
    let page1Cursor: string | undefined
    try {
      const page1 = searchDocuments(demoActor(READER), workspace.id, {
        query: marker,
        limit: 1,
        includeCount: true,
      })
      expect(page1.results).toHaveLength(1)
      expect(page1.count).toBe(2)
      expect(page1.nextCursor).toBeTruthy()
      page1Cursor = page1.nextCursor
    } finally {
      // Revoke HR group membership immediately.
      removeGroupMember(hrGroup.id, readerUser.id)
    }

    // Reusing the pre-revocation cursor must fail with cursor_expired rather than leaking page 2.
    const expiredErr = await capturePublicError(() =>
      searchDocuments(demoActor(READER), workspace.id, {
        query: marker,
        limit: 1,
        cursor: page1Cursor,
      })
    )
    expect(expiredErr?.code).toBe("cursor_expired")

    // Fresh search immediately returns empty again.
    const afterRevoke = searchDocuments(demoActor(READER), workspace.id, {
      query: marker,
      includeCount: true,
    })
    expect(afterRevoke.results).toHaveLength(0)
    expect(afterRevoke.count).toBe(0)

    // Direct deny ACL rule on a previously visible document also removes it and expires cursors.
    const editor = demoActor(EDITOR)
    const denyMarker = `denyrule${Date.now()}`
    const doc1 = await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `deny-1-${denyMarker}.md`,
      markdown: `# Deny One ${denyMarker}\n\nBody ${denyMarker}.\n`,
    })
    await createDocument(editor, {
      folderId: demoItem("release notes").id,
      filename: `deny-2-${denyMarker}.md`,
      markdown: `# Deny Two ${denyMarker}\n\nBody ${denyMarker}.\n`,
    })

    const beforeDeny = searchDocuments(demoActor(READER), workspace.id, {
      query: denyMarker,
      limit: 1,
      includeCount: true,
    })
    expect(beforeDeny.count).toBe(2)
    expect(beforeDeny.nextCursor).toBeTruthy()

    const denyEntry = addAclRule(admin, doc1.documentId, {
      principalType: "user",
      principalId: readerUser.id,
      capability: "view",
      effect: "deny",
    })
    try {
      const afterDeny = searchDocuments(demoActor(READER), workspace.id, {
        query: denyMarker,
        includeCount: true,
      })
      expect(afterDeny.count).toBe(1)
      expect(afterDeny.results.every((r) => r.documentId !== doc1.documentId)).toBe(true)

      const staleAfterDeny = await capturePublicError(() =>
        searchDocuments(demoActor(READER), workspace.id, {
          query: denyMarker,
          limit: 1,
          cursor: beforeDeny.nextCursor,
        })
      )
      expect(staleAfterDeny?.code).toBe("cursor_expired")
    } finally {
      removeAclRule(admin, denyEntry.id)
    }
  })

  test("hidden records and absent records return identical errors across read, history, diff, write, ACL, and search", async () => {
    const reader = demoActor(READER)
    const hrDoc = demoItem("hr/salary-bands.md")
    const hrFolder = demoItem("hr")
    const absentDocId = randomUUID()
    const absentFolderId = randomUUID()
    const absentWorkspaceId = randomUUID()

    // Create a hidden workspace with a root folder that reader has no view access to.
    const hiddenWorkspaceId = randomUUID()
    createWorkspace({
      id: hiddenWorkspaceId,
      name: "Secret Exec",
      slug: `secret-exec-${Date.now()}`,
    })
    insertItem({
      id: randomUUID(),
      workspaceId: hiddenWorkspaceId,
      parentId: null,
      kind: "folder",
      name: "Secret Exec",
      path: "",
      pathKey: "",
    })

    const pairs: Array<[string, () => unknown | Promise<unknown>, () => unknown | Promise<unknown>]> = [
      [
        "readDocument",
        () => readDocument(reader, hrDoc.id),
        () => readDocument(reader, absentDocId),
      ],
      [
        "documentHistory",
        () => documentHistory(reader, hrDoc.id),
        () => documentHistory(reader, absentDocId),
      ],
      [
        "documentDiff",
        () => documentDiff(reader, hrDoc.id, {}),
        () => documentDiff(reader, absentDocId, {}),
      ],
      [
        "readDocumentAtRevision",
        () => readDocumentAtRevision(reader, hrDoc.id, "0".repeat(40)),
        () => readDocumentAtRevision(reader, absentDocId, "0".repeat(40)),
      ],
      [
        "listFolder",
        () => listFolder(reader, hrFolder.id),
        () => listFolder(reader, absentFolderId),
      ],
      [
        "createDocument",
        () =>
          createDocument(reader, {
            folderId: hrFolder.id,
            filename: "probe.md",
            markdown: "# Probe\n",
          }),
        () =>
          createDocument(reader, {
            folderId: absentFolderId,
            filename: "probe.md",
            markdown: "# Probe\n",
          }),
      ],
      [
        "updateDocument",
        () =>
          updateDocument(reader, {
            documentId: hrDoc.id,
            baseRevision: "0".repeat(40),
            markdown: "# Probe\n",
          }),
        () =>
          updateDocument(reader, {
            documentId: absentDocId,
            baseRevision: "0".repeat(40),
            markdown: "# Probe\n",
          }),
      ],
      [
        "restoreDocument",
        () =>
          restoreDocument(reader, {
            documentId: hrDoc.id,
            targetRevision: "0".repeat(40),
            baseRevision: "0".repeat(40),
          }),
        () =>
          restoreDocument(reader, {
            documentId: absentDocId,
            targetRevision: "0".repeat(40),
            baseRevision: "0".repeat(40),
          }),
      ],
      [
        "setInheritance",
        () => setInheritance(reader, hrDoc.id, false),
        () => setInheritance(reader, absentDocId, false),
      ],
      [
        "searchDocuments (hidden vs absent workspace)",
        () => searchDocuments(reader, hiddenWorkspaceId, { query: "secret" }),
        () => searchDocuments(reader, absentWorkspaceId, { query: "secret" }),
      ],
    ]

    for (const [label, hiddenCall, absentCall] of pairs) {
      const hiddenErr = await capturePublicError(hiddenCall)
      const absentErr = await capturePublicError(absentCall)
      expect(hiddenErr, `${label} should fail for hidden item`).not.toBeNull()
      expect(absentErr, `${label} should fail for absent item`).not.toBeNull()
      expect(hiddenErr, `${label} error must match absent`).toEqual(absentErr)
      expect(hiddenErr?.code, `${label} code`).toBe("not_found")
      expect(hiddenErr?.status, `${label} status`).toBe(404)
    }

    // folderDocumentAuthors must not return Git author metadata for hidden paths.
    const authors = await folderDocumentAuthors(reader, demoWorkspace().id, [
      hrDoc.path,
      "non-existent/path.md",
    ])
    expect(authors.size).toBe(0)
  })

  test("invalid and legacy cursors are rejected predictably", () => {
    const reader = demoActor(READER)
    const workspace = demoWorkspace()

    expect(() =>
      searchDocuments(reader, workspace.id, { query: "release", cursor: "not-valid-base64" })
    ).toThrow(AppError)

    const legacyV1 = Buffer.from(
      JSON.stringify({ v: 1, g: 1, o: 0, q: "deadbeef", w: workspace.id, u: reader.userId }),
      "utf8"
    ).toString("base64url")
    expect(
      (() => {
        try {
          searchDocuments(reader, workspace.id, { query: "release", cursor: legacyV1 })
          return null
        } catch (err) {
          return publicError(err).code
        }
      })()
    ).toBe("cursor_expired")
  })
})
