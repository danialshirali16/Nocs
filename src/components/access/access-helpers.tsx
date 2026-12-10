import { CheckIcon, XIcon } from "lucide-react"

import { IdentityAvatar } from "@/components/shared/identity-avatar"
import { Badge } from "@/components/ui/badge"
import type { DecisionReason, NewFileAccessPreview } from "@/server/acl/resolve"

export type UserOption = { id: string; name: string; email: string; isAgent: boolean }
export type GroupOption = { id: string; name: string }
export type RuleRow = {
  id: string
  principalType: "user" | "group"
  principalId: string
  capability: string
  effect: "allow" | "deny"
}

function cleanItemLabel(itemName: string, currentItemName?: string): string {
  if (itemName.toLowerCase().endsWith(".md")) {
    return currentItemName || itemName.slice(0, -3)
  }
  return itemName
}

export function reasonText(reason: DecisionReason, currentItemName?: string): string {
  switch (reason.kind) {
    case "workspace_admin":
      return "Granted as workspace administrator"
    case "rule":
      return `${reason.effect === "allow" ? "Granted" : "Denied"} at ${cleanItemLabel(reason.itemName, currentItemName)}`
    case "inheritance_cutoff":
      return `No rule on ${cleanItemLabel(reason.itemName, currentItemName)}, where inheritance stops`
    case "default_deny":
      return "No matching rule (denied by default)"
    case "ancestor_denied":
      return `Blocked at ${cleanItemLabel(reason.itemName, currentItemName)}: ${reasonText(reason.decision, currentItemName)}`
    case "requires_view":
      return `Editing requires view: ${reasonText(reason.view, currentItemName)}`
    default:
      return "Unknown decision"
  }
}

export function principal(
  row: { principalType: "user" | "group"; principalId: string },
  users: UserOption[],
  groups: GroupOption[]
): { name: string; meta: string; kind: "agent" | "group" | "person" } {
  if (row.principalType === "group") {
    return {
      name: groups.find((group) => group.id === row.principalId)?.name ?? "Unknown group",
      meta: "Group",
      kind: "group",
    }
  }
  const user = users.find((candidate) => candidate.id === row.principalId)
  return {
    name: user?.name ?? "Unknown user",
    meta: user?.isAgent ? "AI agent · service account" : (user?.email ?? "User"),
    kind: user?.isAgent ? "agent" : "person",
  }
}

export function capabilityLabel(value: string): string {
  if (value === "manage_access") return "Manage access"
  if (value === "edit") return "Edit"
  if (value === "view") return "View"
  return value
}

export function CapabilityBadge({ value }: { value: string }) {
  return (
    <Badge variant="outline" className="h-5 rounded px-1.5 text-[11px] font-normal">
      {capabilityLabel(value)}
    </Badge>
  )
}

export function EffectBadge({ effect }: { effect: "allow" | "deny" }) {
  return (
    <Badge
      variant={effect === "allow" ? "secondary" : "outline"}
      className={
        effect === "allow"
          ? "h-5 gap-1 rounded-full bg-accent-subtle px-2 text-[11px] font-medium text-accent-subtle-foreground"
          : "h-5 gap-1 rounded-full border-destructive/30 bg-diff-remove/60 px-2 text-[11px] font-medium text-destructive"
      }
    >
      {effect === "allow" ? <CheckIcon className="size-3" /> : <XIcon className="size-3" />}
      {effect === "allow" ? "Allow" : "Deny"}
    </Badge>
  )
}

export function NewFilePreviewSection({
  itemName,
  rows,
}: {
  itemName: string
  rows: NewFileAccessPreview[]
}) {
  return (
    <section className="mt-5" aria-labelledby="new-file-preview-heading">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="new-file-preview-heading"
          className="text-[13px] font-semibold text-foreground"
        >
          Effective access for newly created files
        </h2>
      </div>
      <p className="mt-1 text-xs leading-4 text-muted-foreground">
        New documents created here inherit this folder&apos;s permissions automatically unless a
        direct rule or inheritance cutoff is added on the file.
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
        <span className="rounded bg-secondary px-1.5 py-0.5 text-foreground/85">
          {rows.filter((row) => row.canView).length} can view
        </span>
        <span className="rounded bg-secondary px-1.5 py-0.5 text-foreground/85">
          {rows.filter((row) => row.canEdit).length} can edit
        </span>
        <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
          {rows.filter((row) => !row.canView).length} hidden
        </span>
      </div>
      <ul className="mt-2 divide-y divide-border/70 overflow-hidden rounded-lg border border-border bg-background">
        {rows.map((row) => {
          const statusLabel = row.canEdit
            ? "View & edit"
            : row.canView
              ? "Read only"
              : "Hidden"
          const explanation = row.canEdit
            ? reasonText(row.editReason, itemName)
            : reasonText(row.viewReason, itemName)
          return (
            <li key={row.userId} className="flex items-start gap-2.5 px-3 py-2">
              <IdentityAvatar
                name={row.name}
                kind={row.isAgent ? "agent" : "person"}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[12.5px] font-medium text-foreground">
                      {row.name}
                    </span>
                    {row.isAgent ? (
                      <span className="shrink-0 rounded bg-accent-subtle px-1 py-0.5 text-[10px] font-medium text-accent-subtle-foreground">
                        AI agent
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={
                      row.canEdit
                        ? "shrink-0 rounded bg-success/12 px-1.5 py-0.5 text-[10.5px] font-medium text-success"
                        : row.canView
                          ? "shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[10.5px] font-medium text-foreground/85"
                          : "shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground"
                    }
                  >
                    {statusLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                  {explanation}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
