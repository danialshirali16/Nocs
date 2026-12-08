import { randomUUID } from "node:crypto"
import { beforeAll, describe, expect, test } from "vitest"

import { addAclRule, removeAclRule } from "@/server/acl/manage"
import {
  effectiveAccess,
  effectiveEdit,
  effectiveManage,
  effectiveView,
  loadAclContext,
} from "@/server/acl/resolve"
import { createFolder } from "@/server/documents/service"
import { deleteAclEntry, getAclEntry, insertAclEntry } from "@/server/db/repo"
import { ForbiddenError } from "@/server/errors"
import {
  agentActor,
  demoActor,
  demoGroup,
  demoItem,
  demoUser,
  demoWorkspace,
  seedDemoData,
} from "./fixtures"

const ADMIN = "admin@folio.local"
const READER = "reader@folio.local"
const AUTHOR = "author@folio.local"
const EDITOR = "editor@folio.local"
const HR = "hr@folio.local"

function context(email: string) {
  return loadAclContext(demoUser(email).id, demoWorkspace().id)
}

beforeAll(() => {
  seedDemoData()
})

describe("ACL resolution", () => {
  test("author can view but not edit the inheritance-disabled note", () => {
    const ctx = context(AUTHOR)
    const note = demoItem("release notes/editor-handoff.md")
    expect(effectiveView(ctx, note.id).allowed).toBe(true)
    expect(effectiveEdit(ctx, note.id).allowed).toBe(false)
  })

  test("editor can edit the restricted note and manage the folder", () => {
    const ctx = context(EDITOR)
    const note = demoItem("release notes/editor-handoff.md")
    const folder = demoItem("release notes")
    expect(effectiveEdit(ctx, note.id).allowed).toBe(true)
    expect(effectiveManage(ctx, folder.id).allowed).toBe(true)
    expect(effectiveManage(ctx, note.id).allowed).toBe(false)
  })

  test("a group grant does not exclude others; the HR cutoff does", () => {
    const reader = context(READER)
    const hr = context(HR)
    const doc = demoItem("hr/salary-bands.md")
    expect(effectiveView(reader, doc.id).allowed).toBe(false)
    expect(effectiveView(hr, doc.id).allowed).toBe(true)
    expect(effectiveEdit(hr, doc.id).allowed).toBe(false)
  })

  test("workspace admins get implicit view and manage, not edit, in a cut-off branch", () => {
    const ctx = context(ADMIN)
    const hr = demoItem("hr/salary-bands.md")
    expect(effectiveView(ctx, hr.id).allowed).toBe(true)
    expect(effectiveManage(ctx, hr.id).allowed).toBe(true)
    expect(effectiveEdit(ctx, hr.id).allowed).toBe(false)
  })

  test("deny wins at the same level", () => {
    const q4 = demoItem("release notes/2026-q4-release.md")
    const productTeam = demoGroup("product-team")
    const original = getAclEntry(q4.id, "group", productTeam.id, "view")
    const entryId = original?.id ?? randomUUID()
    insertAclEntry({
      id: entryId,
      itemId: q4.id,
      principalType: "group",
      principalId: productTeam.id,
      capability: "view",
      effect: "deny",
      createdBy: "test",
    })
    try {
      expect(effectiveView(context(AUTHOR), q4.id).allowed).toBe(false)
    } finally {
      if (original) {
        insertAclEntry({
          id: original.id,
          itemId: q4.id,
          principalType: "group",
          principalId: productTeam.id,
          capability: "view",
          effect: original.effect,
          createdBy: original.created_by,
        })
      } else {
        deleteAclEntry(entryId)
      }
    }
  })

  test("a child allow cannot expose a document under an ancestor view deny", () => {
    const folder = demoItem("release notes")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const productTeam = demoGroup("product-team")
    const original = getAclEntry(folder.id, "group", productTeam.id, "view")
    const entryId = original?.id ?? randomUUID()
    insertAclEntry({
      id: entryId,
      itemId: folder.id,
      principalType: "group",
      principalId: productTeam.id,
      capability: "view",
      effect: "deny",
      createdBy: "test",
    })
    try {
      const ctx = context(AUTHOR)
      expect(effectiveView(ctx, q4.id).allowed).toBe(false)
    } finally {
      if (original) {
        insertAclEntry({
          id: original.id,
          itemId: folder.id,
          principalType: "group",
          principalId: productTeam.id,
          capability: "view",
          effect: original.effect,
          createdBy: original.created_by,
        })
      } else {
        deleteAclEntry(entryId)
      }
    }
  })

  test("a direct edit allow overrides an ancestor edit deny", () => {
    const folder = demoItem("release notes")
    const q4 = demoItem("release notes/2026-q4-release.md")
    const productTeam = demoGroup("product-team")
    const author = demoUser(AUTHOR)
    const original = getAclEntry(folder.id, "group", productTeam.id, "edit")
    const denyId = original?.id ?? randomUUID()
    const allowId = randomUUID()
    insertAclEntry({
      id: denyId,
      itemId: folder.id,
      principalType: "group",
      principalId: productTeam.id,
      capability: "edit",
      effect: "deny",
      createdBy: "test",
    })
    insertAclEntry({
      id: allowId,
      itemId: q4.id,
      principalType: "user",
      principalId: author.id,
      capability: "edit",
      effect: "allow",
      createdBy: "test",
    })
    try {
      const ctx = context(AUTHOR)
      expect(effectiveEdit(ctx, q4.id).allowed).toBe(true)
    } finally {
      if (original) {
        insertAclEntry({
          id: original.id,
          itemId: folder.id,
          principalType: "group",
          principalId: productTeam.id,
          capability: "edit",
          effect: original.effect,
          createdBy: original.created_by,
        })
      } else {
        deleteAclEntry(denyId)
      }
      deleteAclEntry(allowId)
    }
  })

  test("an inheritance cutoff with no matching rule denies the subtree", () => {
    const editor = context(EDITOR)
    const note = demoItem("release notes/editor-handoff.md")
    const access = effectiveAccess(editor, note.id)
    expect(access.view.allowed).toBe(true)
    expect(access.edit.allowed).toBe(true)
    // The note stops inheritance, so manage_access from the folder does not reach it.
    expect(access.manage_access.allowed).toBe(false)
  })
})

describe("ACL management", () => {
  test("a delegated manager can grant edit within scope", () => {
    const editor = demoActor(EDITOR)
    const reader = demoUser(READER)
    const folder = demoItem("release notes")
    addAclRule(editor, folder.id, {
      principalType: "user",
      principalId: reader.id,
      capability: "edit",
      effect: "allow",
    })
    try {
      const ctx = context(READER)
      expect(effectiveEdit(ctx, folder.id).allowed).toBe(true)
    } finally {
      const entry = (loadAclContext(demoUser(EDITOR).id, demoWorkspace().id).entriesByItem.get(folder.id) ?? []).find(
        (candidate) =>
          candidate.principal_type === "user" &&
          candidate.principal_id === reader.id &&
          candidate.capability === "edit"
      )
      if (entry) removeAclRule(editor, entry.id)
    }
  })

  test("a delegated manager cannot grant manage_access", () => {
    const editor = demoActor(EDITOR)
    const reader = demoUser(READER)
    const folder = demoItem("release notes")
    expect(() =>
      addAclRule(editor, folder.id, {
        principalType: "user",
        principalId: reader.id,
        capability: "manage_access",
        effect: "allow",
      })
    ).toThrow(ForbiddenError)
  })

  test("a manager cannot change access outside their scope", () => {
    const editor = demoActor(EDITOR)
    const reader = demoUser(READER)
    const hr = demoItem("hr")
    expect(() =>
      addAclRule(editor, hr.id, {
        principalType: "user",
        principalId: reader.id,
        capability: "view",
        effect: "allow",
      })
    ).toThrow()
  })

  test("a workspace admin cannot grant themselves edit", () => {
    const admin = demoActor(ADMIN)
    const hr = demoItem("hr/salary-bands.md")
    expect(() =>
      addAclRule(admin, hr.id, {
        principalType: "user",
        principalId: admin.userId,
        capability: "edit",
        effect: "allow",
      })
    ).toThrow(ForbiddenError)
  })

  test("a delegated manager cannot escalate through a group they belong to", async () => {
    const admin = demoActor(ADMIN)
    const editor = demoActor(EDITOR)
    const releaseNotes = demoItem("release notes")
    const folder = await createFolder(admin, releaseNotes.id, "Managed for escalation")
    insertAclEntry({
      id: randomUUID(),
      itemId: folder.id,
      principalType: "user",
      principalId: editor.userId,
      capability: "manage_access",
      effect: "allow",
      createdBy: "test",
    })
    insertAclEntry({
      id: randomUUID(),
      itemId: folder.id,
      principalType: "group",
      principalId: demoGroup("product-team").id,
      capability: "view",
      effect: "allow",
      createdBy: "test",
    })
    const { setItemInherit } = await import("@/server/db/repo")
    setItemInherit(folder.id, false)

    const productTeam = demoGroup("product-team")
    expect(() =>
      addAclRule(editor, folder.id, {
        principalType: "group",
        principalId: productTeam.id,
        capability: "edit",
        effect: "allow",
      })
    ).toThrow(ForbiddenError)
  })

  test("agent and write token scope fixture is available", () => {
    const agent = agentActor()
    expect(agent.user.is_agent).toBe(1)
    expect(agent.tokenScopes).toContain("write")
  })
})
