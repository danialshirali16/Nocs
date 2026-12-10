import { promises as fs } from "node:fs"
import path from "node:path"
import { beforeAll, describe, expect, test } from "vitest"

import { workspaceRepoDir } from "@/server/config"
import { removeGroupMember, addGroupMember } from "@/server/db/repo"
import {
  documentHistory,
  getDocumentPresentation,
  isPinnedForActor,
  listPinnedItems,
  listRecentDocuments,
  markAgentInboxSeen,
  readDocument,
  recordDocumentView,
  setPinState,
  updateDocument,
  updateItemPresentation,
  workspaceAgentActivity,
} from "@/server/documents/service"
import { ForbiddenError, InvalidInputError, NotFoundError } from "@/server/errors"
import {
  agentActor,
  demoActor,
  demoGroup,
  demoItem,
  demoUser,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

const ABSENT_ID = "00000000-0000-4000-8000-000000000000"

beforeAll(() => {
  seedDemoData()
})

describe("workspace UX services (pins, recents, presentation, agent inbox)", () => {
  test("A3 confidentiality: hidden items throw identical NotFoundError for pins and presentation", () => {
    const reader = demoActor("reader@nocs.local")
    const hrDoc = demoItem("hr/salary-bands.md")

    expect(() => setPinState(reader, hrDoc.id, true)).toThrow(NotFoundError)
    expect(() => setPinState(reader, ABSENT_ID, true)).toThrow(NotFoundError)
    expect(() => getDocumentPresentation(reader, hrDoc.id)).toThrow(NotFoundError)
    expect(() => getDocumentPresentation(reader, ABSENT_ID)).toThrow(NotFoundError)
    expect(() =>
      updateItemPresentation(reader, hrDoc.id, { coverPreset: "mint-triangles" })
    ).toThrow(NotFoundError)
    expect(() =>
      updateItemPresentation(reader, ABSENT_ID, { coverPreset: "mint-triangles" })
    ).toThrow(NotFoundError)
    expect(isPinnedForActor(reader, hrDoc.id)).toBe(false)
  })

  test("pins and recent views respect ACL revocation immediately", async () => {
    const ws = demoWorkspace()
    const hrUser = demoUser("hr@nocs.local")
    const hrActor = demoActor("hr@nocs.local")
    const hrGroup = demoGroup("hr-team")
    const hrDoc = demoItem("hr/salary-bands.md")

    setPinState(hrActor, hrDoc.id, true)
    recordDocumentView(hrActor, hrDoc.id)
    expect(isPinnedForActor(hrActor, hrDoc.id)).toBe(true)
    expect(listPinnedItems(hrActor, ws.id, ws.slug).some((p) => p.id === hrDoc.id)).toBe(true)
    const recentsBefore = await listRecentDocuments(hrActor, ws.id, ws.slug)
    expect(recentsBefore.personallyViewed.some((doc) => doc.id === hrDoc.id)).toBe(true)

    removeGroupMember(hrGroup.id, hrUser.id)
    try {
      expect(isPinnedForActor(hrActor, hrDoc.id)).toBe(false)
      expect(listPinnedItems(hrActor, ws.id, ws.slug).some((p) => p.id === hrDoc.id)).toBe(false)
      const recentsAfter = await listRecentDocuments(hrActor, ws.id, ws.slug)
      expect(recentsAfter.personallyViewed.some((doc) => doc.id === hrDoc.id)).toBe(false)
      expect(recentsAfter.workspaceUpdated.some((doc) => doc.id === hrDoc.id)).toBe(false)
    } finally {
      addGroupMember(hrGroup.id, hrUser.id)
      setPinState(hrActor, hrDoc.id, false)
    }
  })

  test("presentation requires edit access, validates presets/icons, and never mutates .md files or Git", async () => {
    const reader = demoActor("reader@nocs.local")
    const editor = demoActor("editor@nocs.local")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const ws = demoWorkspace()
    const filePath = path.join(workspaceRepoDir(ws.id), q4.path)

    // View-only user can pin, but cannot edit presentation.
    expect(setPinState(reader, q4.id, true)).toEqual({ pinned: true })
    expect(setPinState(reader, q4.id, false)).toEqual({ pinned: false })
    expect(() =>
      updateItemPresentation(reader, q4.id, { coverPreset: "mint-triangles" })
    ).toThrow(ForbiddenError)

    // Invalid inputs rejected cleanly.
    expect(() =>
      updateItemPresentation(editor, q4.id, { coverPreset: "not-a-preset" })
    ).toThrow(InvalidInputError)
    expect(() =>
      updateItemPresentation(editor, q4.id, { iconKind: "lucide", iconValue: "unknown-icon" })
    ).toThrow(InvalidInputError)
    expect(() =>
      updateItemPresentation(editor, q4.id, { iconKind: "emoji", iconValue: "not-emoji" })
    ).toThrow(InvalidInputError)

    const beforeDisk = await fs.readFile(filePath, "utf8")
    const beforeHistory = await documentHistory(editor, q4.id)

    const updated = updateItemPresentation(editor, q4.id, {
      coverPreset: "mint-triangles",
      iconKind: "lucide",
      iconValue: "rocket",
      iconColor: "emerald",
    })
    expect(updated).toEqual({
      coverPreset: "mint-triangles",
      iconKind: "lucide",
      iconValue: "rocket",
      iconColor: "emerald",
    })
    expect(getDocumentPresentation(reader, q4.id)).toEqual(updated)

    // Pure Markdown guarantee: file on disk and Git commit history are untouched.
    const afterDisk = await fs.readFile(filePath, "utf8")
    const afterHistory = await documentHistory(editor, q4.id)
    expect(afterDisk).toBe(beforeDisk)
    expect(afterHistory.revisions.length).toBe(beforeHistory.revisions.length)

    // Clearing presentation resets cleanly to null.
    expect(updateItemPresentation(editor, q4.id, {})).toBeNull()
    expect(getDocumentPresentation(reader, q4.id)).toBeNull()
  })

  test("agent activity inbox surfaces authorized MCP edits, tracks mark-seen, and never leaks hidden docs", async () => {
    const ws = demoWorkspace()
    const editor = demoActor("editor@nocs.local")
    const q3 = demoItem("release notes/2026-q3-release.md")
    const doc = await readDocument(agentActor(), q3.id)

    const result = await updateDocument(agentActor(), {
      documentId: q3.id,
      baseRevision: doc.revision ?? "",
      markdown: `${doc.content}\n- Inbox verification bullet.\n`,
    })

    const inboxBefore = await workspaceAgentActivity(editor, ws.id, ws.slug, 15)
    expect(inboxBefore.items.some((item) => item.revision === result.revision)).toBe(true)
    expect(inboxBefore.unreadCount).toBeGreaterThanOrEqual(1)
    expect(inboxBefore.items.some((item) => item.title.toLowerCase().includes("salary"))).toBe(
      false
    )

    markAgentInboxSeen(editor, ws.id)
    const inboxAfter = await workspaceAgentActivity(editor, ws.id, ws.slug, 15)
    expect(inboxAfter.unreadCount).toBe(0)
  })
})
