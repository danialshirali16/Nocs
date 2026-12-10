import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  CapabilityBadge,
  EffectBadge,
  NewFilePreviewSection,
  capabilityLabel,
  principal,
  reasonText,
  type GroupOption,
  type UserOption,
} from "@/components/access/access-helpers"
import {
  ActorAttribution,
  actorKind,
  actorTypeLabel,
  describeActor,
  sourceLabel,
} from "@/components/shared/actor-attribution"
import type { DecisionReason, NewFileAccessPreview } from "@/server/acl/resolve"

describe("actor-attribution helpers", () => {
  it("classifies actor kinds", () => {
    expect(actorKind("agent")).toBe("agent")
    expect(actorKind("system")).toBe("system")
    expect(actorKind("user")).toBe("person")
    expect(actorKind(null)).toBe("person")
    expect(actorKind(undefined)).toBe("person")
  })

  it("labels sources in full and non-web modes", () => {
    expect(sourceLabel("mcp")).toBe("via MCP")
    expect(sourceLabel("mcp", "non-web")).toBe("via MCP")
    expect(sourceLabel("recovery")).toBe("Recovery")
    expect(sourceLabel("web", "full")).toBe("Browser")
    expect(sourceLabel("web", "non-web")).toBeNull()
    expect(sourceLabel("other")).toBeNull()
    expect(sourceLabel(null)).toBeNull()
  })

  it("labels actor types", () => {
    expect(actorTypeLabel("agent")).toBe("AI agent")
    expect(actorTypeLabel("system")).toBe("System")
    expect(actorTypeLabel("user")).toBeNull()
    expect(actorTypeLabel(null)).toBeNull()
  })

  it("describes actors with type, source, and time", () => {
    expect(describeActor({ name: "Ada Lovelace", actorType: "user", source: "web" })).toBe(
      "Ada Lovelace · Browser"
    )
    expect(describeActor({ name: "Writer Bot", actorType: "agent", source: "mcp" })).toBe(
      "Writer Bot · AI agent · via MCP"
    )
    expect(
      describeActor({ name: "Ada", actorType: "user", source: "web", sourceMode: "non-web" })
    ).toBe("Ada")
    expect(describeActor({ name: "Root", actorType: "system", source: "recovery" })).toBe(
      "Root · System · Recovery"
    )
    expect(
      describeActor({
        name: "Ada",
        actorType: "user",
        source: "web",
        date: new Date().toISOString(),
      })
    ).toBe("Ada · Browser · just now")
  })
})

describe("ActorAttribution", () => {
  it("renders a human web user", () => {
    render(<ActorAttribution name="Ada Lovelace" actorType="user" source="web" />)

    expect(screen.getByText("Ada Lovelace")).toBeTruthy()
    expect(screen.getByText("Browser")).toBeTruthy()
    expect(screen.queryByText("AI agent")).toBeNull()
  })

  it("renders an AI agent acting via MCP", () => {
    render(<ActorAttribution name="Writer Bot" actorType="agent" source="mcp" />)

    expect(screen.getByText("Writer Bot")).toBeTruthy()
    expect(screen.getByText("AI agent")).toBeTruthy()
    expect(screen.getByText("via MCP")).toBeTruthy()
  })
})

describe("access-helpers", () => {
  it("describes decision reasons in plain language", () => {
    const allowRule: DecisionReason = {
      kind: "rule",
      itemId: "i1",
      itemName: "notes.md",
      effect: "allow",
      distance: 0,
    }
    const denyRule: DecisionReason = {
      kind: "rule",
      itemId: "i1",
      itemName: "notes.md",
      effect: "deny",
      distance: 0,
    }

    expect(reasonText(allowRule)).toBe("Granted at notes")
    expect(reasonText(allowRule, "Current Page")).toBe("Granted at Current Page")
    expect(reasonText(denyRule)).toBe("Denied at notes")
    expect(reasonText({ kind: "workspace_admin", capability: "edit" })).toBe(
      "Granted as workspace administrator"
    )
    expect(
      reasonText({ kind: "inheritance_cutoff", itemId: "i1", itemName: "docs.md", distance: 1 })
    ).toBe("No rule on docs, where inheritance stops")
    expect(reasonText({ kind: "default_deny" })).toBe("No matching rule (denied by default)")
    expect(
      reasonText({
        kind: "ancestor_denied",
        itemId: "i1",
        itemName: "notes.md",
        decision: { kind: "workspace_admin", capability: "view" },
      })
    ).toBe("Blocked at notes: Granted as workspace administrator")
    expect(
      reasonText({ kind: "requires_view", view: { kind: "default_deny" } })
    ).toBe("Editing requires view: No matching rule (denied by default)")
  })

  it("resolves principals for users and groups", () => {
    const users: UserOption[] = [
      { id: "u1", name: "Ada Lovelace", email: "ada@example.com", isAgent: false },
      { id: "u2", name: "Writer Bot", email: "bot@example.com", isAgent: true },
    ]
    const groups: GroupOption[] = [{ id: "g1", name: "Editors" }]

    expect(principal({ principalType: "group", principalId: "g1" }, users, groups)).toEqual({
      name: "Editors",
      meta: "Group",
      kind: "group",
    })
    expect(principal({ principalType: "group", principalId: "missing" }, users, groups)).toEqual({
      name: "Unknown group",
      meta: "Group",
      kind: "group",
    })
    expect(principal({ principalType: "user", principalId: "u1" }, users, groups)).toEqual({
      name: "Ada Lovelace",
      meta: "ada@example.com",
      kind: "person",
    })
    expect(principal({ principalType: "user", principalId: "u2" }, users, groups)).toEqual({
      name: "Writer Bot",
      meta: "AI agent · service account",
      kind: "agent",
    })
    expect(principal({ principalType: "user", principalId: "missing" }, users, groups)).toEqual({
      name: "Unknown user",
      meta: "User",
      kind: "person",
    })
  })

  it("labels capabilities", () => {
    expect(capabilityLabel("manage_access")).toBe("Manage access")
    expect(capabilityLabel("edit")).toBe("Edit")
    expect(capabilityLabel("view")).toBe("View")
    expect(capabilityLabel("custom")).toBe("custom")
  })

  it("renders capability and effect badges", () => {
    render(<CapabilityBadge value="manage_access" />)
    expect(screen.getByText("Manage access")).toBeTruthy()

    render(<EffectBadge effect="allow" />)
    expect(screen.getByText("Allow")).toBeTruthy()

    render(<EffectBadge effect="deny" />)
    expect(screen.getByText("Deny")).toBeTruthy()
  })

  it("renders the new-file preview section with counts and reasons", () => {
    const rows: NewFileAccessPreview[] = [
      {
        userId: "u1",
        name: "Ada Lovelace",
        email: "ada@example.com",
        isAgent: false,
        canView: true,
        canEdit: true,
        viewReason: { kind: "workspace_admin", capability: "view" },
        editReason: { kind: "workspace_admin", capability: "edit" },
      },
      {
        userId: "u2",
        name: "Bob",
        email: "bob@example.com",
        isAgent: false,
        canView: true,
        canEdit: false,
        viewReason: {
          kind: "rule",
          itemId: "i1",
          itemName: "folder",
          effect: "allow",
          distance: 0,
        },
        editReason: { kind: "default_deny" },
      },
      {
        userId: "u3",
        name: "Writer Bot",
        email: "bot@example.com",
        isAgent: true,
        canView: false,
        canEdit: false,
        viewReason: { kind: "default_deny" },
        editReason: { kind: "default_deny" },
      },
    ]

    render(<NewFilePreviewSection itemName="notes.md" rows={rows} />)

    expect(
      screen.getByRole("heading", { name: "Effective access for newly created files" })
    ).toBeTruthy()
    expect(screen.getByText("2 can view")).toBeTruthy()
    expect(screen.getByText("1 can edit")).toBeTruthy()
    expect(screen.getByText("1 hidden")).toBeTruthy()
    expect(screen.getByText("View & edit")).toBeTruthy()
    expect(screen.getByText("Read only")).toBeTruthy()
    expect(screen.getByText("Hidden")).toBeTruthy()
    expect(screen.getByText("AI agent")).toBeTruthy()
    expect(screen.getByText("Granted as workspace administrator")).toBeTruthy()
    expect(screen.getByText("Granted at folder")).toBeTruthy()
    expect(screen.getByText("No matching rule (denied by default)")).toBeTruthy()
  })
})
