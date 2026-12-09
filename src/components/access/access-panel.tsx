"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  FolderIcon,
  LockIcon,
  MinusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react"

import {
  addAclRuleAction,
  removeAclRuleAction,
  setApprovalPolicyAction,
  setInheritanceAction,
} from "@/app/actions/access"
import { IdentityAvatar } from "@/components/shared/identity-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type {
  ApprovalPolicy,
  DecisionReason,
  EffectiveAccess,
  NewFileAccessPreview,
} from "@/server/acl/resolve"

type UserOption = { id: string; name: string; email: string; isAgent: boolean }
type GroupOption = { id: string; name: string }
type RuleRow = {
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

function reasonText(reason: DecisionReason, currentItemName?: string): string {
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

function principal(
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

function capabilityLabel(value: string): string {
  if (value === "manage_access") return "Manage access"
  if (value === "edit") return "Edit"
  if (value === "view") return "View"
  return value
}

function CapabilityBadge({ value }: { value: string }) {
  return (
    <Badge variant="outline" className="h-5 rounded px-1.5 text-[11px] font-normal">
      {capabilityLabel(value)}
    </Badge>
  )
}

function EffectBadge({ effect }: { effect: "allow" | "deny" }) {
  return (
    <Badge
      variant={effect === "allow" ? "secondary" : "outline"}
      className={
        effect === "allow"
          ? "h-5 gap-1 rounded px-1.5 text-[11px] font-medium text-success"
          : "h-5 gap-1 rounded border-destructive/30 px-1.5 text-[11px] font-medium text-destructive"
      }
    >
      {effect === "allow" ? <CheckIcon className="size-3" /> : <XIcon className="size-3" />}
      {effect === "allow" ? "Allow" : "Deny"}
    </Badge>
  )
}

export function AccessPanel({
  item,
  direct,
  inherited,
  effective,
  newFilePreview,
  users,
  groups,
  isWorkspaceAdmin,
  inheritAcl,
  hasParent,
  approvalPolicy,
  closeHref,
}: {
  item: { id: string; name: string; folderLabel: string; kind: "folder" | "document" }
  direct: RuleRow[]
  inherited: Array<{ id: string; name: string; entries: RuleRow[] }>
  effective: EffectiveAccess
  newFilePreview?: NewFileAccessPreview[]
  users: UserOption[]
  groups: GroupOption[]
  isWorkspaceAdmin: boolean
  inheritAcl: boolean
  hasParent: boolean
  approvalPolicy: ApprovalPolicy
  closeHref: string
}) {
  const router = useRouter()
  const [principalValue, setPrincipalValue] = React.useState("")
  const [capability, setCapability] = React.useState("view")
  const [effect, setEffect] = React.useState<"allow" | "deny">("allow")
  const [pendingInherit, setPendingInherit] = React.useState<boolean | null>(null)
  const [inheritPrompt, setInheritPrompt] = React.useState<boolean | null>(null)
  const [pendingApproval, setPendingApproval] = React.useState<boolean | null>(null)
  const [pending, setPending] = React.useState(false)
  const [actionError, setActionError] = React.useState<string | null>(null)
  const [ruleError, setRuleError] = React.useState<string | null>(null)

  const inherit = pendingInherit ?? inheritAcl
  const directApproval = pendingApproval ?? approvalPolicy.direct
  const inheritedApproval = approvalPolicy.required && !approvalPolicy.direct

  async function addRule(event: React.FormEvent) {
    event.preventDefault()
    setActionError(null)
    setRuleError(null)
    const [type, id] = principalValue.split(":")
    if ((type !== "user" && type !== "group") || !id) {
      setActionError("Choose a user, agent, or group")
      return
    }
    setPending(true)
    const result = await addAclRuleAction(item.id, {
      principalType: type,
      principalId: id,
      capability: capability as "view" | "edit" | "manage_access",
      effect,
    })
    setPending(false)
    if (!result.ok) {
      setActionError(result.error.message)
      return
    }
    setPrincipalValue("")
    toast.success("Access rule saved")
    router.refresh()
  }

  async function toggleRuleEffect(entry: RuleRow) {
    setPending(true)
    setRuleError(null)
    const nextEffect = entry.effect === "allow" ? "deny" : "allow"
    const result = await addAclRuleAction(item.id, {
      principalType: entry.principalType,
      principalId: entry.principalId,
      capability: entry.capability as "view" | "edit" | "manage_access",
      effect: nextEffect,
    })
    setPending(false)
    if (!result.ok) {
      setRuleError(result.error.message)
      return
    }
    toast.success(`Rule updated to ${nextEffect === "allow" ? "Allow" : "Deny"}`)
    router.refresh()
  }

  async function removeRule(entryId: string) {
    setPending(true)
    setRuleError(null)
    const result = await removeAclRuleAction(entryId)
    setPending(false)
    if (!result.ok) {
      setRuleError(result.error.message)
      return
    }
    toast.success("Access rule removed")
    router.refresh()
  }

  async function changeInheritance(next: boolean) {
    setPendingInherit(next)
    setRuleError(null)
    setPending(true)
    const result = await setInheritanceAction(item.id, next)
    setPending(false)
    setPendingInherit(null)
    if (!result.ok) {
      setRuleError(result.error.message)
      return
    }
    setInheritPrompt(null)
    toast.success(next ? "Inheritance enabled" : "Inheritance turned off")
    router.refresh()
  }

  async function changeApprovalPolicy(next: boolean) {
    setPendingApproval(next)
    setRuleError(null)
    setPending(true)
    const result = await setApprovalPolicyAction(item.id, next)
    setPending(false)
    setPendingApproval(null)
    if (!result.ok) {
      setRuleError(result.error.message)
      return
    }
    toast.success(
      next
        ? "Approval required before publishing"
        : "Direct publishing restored on this item"
    )
    router.refresh()
  }

  const capabilities = [
    ["View", effective.view],
    ["Edit", effective.edit],
    ["Manage access", effective.manage_access],
  ] as const

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border/80 px-3.5">
        <LockIcon className="size-4 text-muted-foreground" />
        <span className="text-[13.5px] font-semibold">Access</span>
        <Badge variant="secondary" className="h-5 rounded px-1.5 text-[11px] font-normal capitalize text-muted-foreground">
          {item.kind}
        </Badge>
        <div className="ml-auto flex items-center">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="size-7 rounded-[5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label="Close access settings"
                  render={<Link href={closeHref} />}
                >
                  <XIcon className="size-4" />
                </Button>
              }
            />
            <TooltipContent>Close access</TooltipContent>
          </Tooltip>
        </div>
      </header>

      <div className="nocs-scroll min-h-0 flex-1 overflow-y-auto p-3.5">
        <p dir="auto" className="truncate text-[14px] font-semibold text-foreground">
          {item.name}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.folderLabel}</p>

        <section className="mt-4" aria-labelledby="effective-heading">
          <h2 id="effective-heading" className="text-[13px] font-semibold text-foreground">
            Your effective access
          </h2>
          <div className="mt-2 divide-y divide-border/70 rounded-lg border border-border bg-background">
            {capabilities.map(([label, decision]) => (
              <div key={label} className="px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-foreground">{label}</span>
                  <span
                    className={
                      decision.allowed
                        ? "inline-flex shrink-0 items-center gap-1 rounded bg-success/12 px-1.5 py-0.5 text-[11px] font-medium text-success"
                        : "inline-flex shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                    }
                  >
                    {decision.allowed ? (
                      <CheckIcon className="size-2.5" aria-hidden="true" />
                    ) : (
                      <MinusIcon className="size-2.5" aria-hidden="true" />
                    )}
                    {decision.allowed ? "Allowed" : "Denied"}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-4 text-muted-foreground">
                  {reasonText(decision.reason, item.name)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {ruleError ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs leading-5 text-destructive"
          >
            {ruleError}
          </p>
        ) : null}

        <section className="mt-5" aria-labelledby="approval-policy-heading">
          <div className="rounded-lg border border-border bg-background px-3 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="approval-policy-heading"
                  className="text-[13px] font-semibold text-foreground"
                >
                  Require approval
                </h2>
                <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                  Route edits from web and MCP into proposals until an independent human approver
                  publishes them.
                </p>
              </div>
              <Switch
                checked={directApproval}
                disabled={pending}
                onCheckedChange={(checked) => void changeApprovalPolicy(Boolean(checked))}
                aria-label="Require approval before publishing"
              />
            </div>
            {inheritedApproval && approvalPolicy.sourceItemName ? (
              <p className="mt-2 rounded-md border border-border/80 bg-secondary/50 px-2 py-1.5 text-[11.5px] leading-4 text-muted-foreground">
                Protected by parent folder{" "}
                <span className="font-medium text-foreground">
                  {approvalPolicy.sourceItemName}
                </span>
                . Descendant items remain proposal-only even if ACL inheritance is off.
              </p>
            ) : null}
          </div>
        </section>

        {item.kind === "folder" && newFilePreview ? (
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
                {newFilePreview.filter((row) => row.canView).length} can view
              </span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-foreground/85">
                {newFilePreview.filter((row) => row.canEdit).length} can edit
              </span>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-muted-foreground">
                {newFilePreview.filter((row) => !row.canView).length} hidden
              </span>
            </div>
            <ul className="mt-2 divide-y divide-border/70 overflow-hidden rounded-lg border border-border bg-background">
              {newFilePreview.map((row) => {
                const statusLabel = row.canEdit
                  ? "View & edit"
                  : row.canView
                    ? "Read only"
                    : "Hidden"
                const explanation = row.canEdit
                  ? reasonText(row.editReason, item.name)
                  : reasonText(row.viewReason, item.name)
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
        ) : null}

        <section className="mt-5" aria-labelledby="direct-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="direct-heading" className="text-[13px] font-semibold text-foreground">
              Direct rules
            </h2>
            <a
              href="#add-rule"
              className="inline-flex min-h-6 items-center text-xs font-medium text-primary hover:underline"
            >
              Add rule
            </a>
          </div>
          <p className="mt-1 text-xs leading-4 text-muted-foreground">
            Rules set on this {item.kind}. Deny wins over allow at the same level.
          </p>
          {direct.length === 0 ? (
            <div className="mt-2 rounded-lg border border-dashed border-border px-3 py-4 text-xs leading-5 text-muted-foreground">
              No direct rules. Access comes from inherited rules or the default deny.
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
              {direct.map((entry) => {
                const subject = principal(entry, users, groups)
                const canModify =
                  entry.capability !== "manage_access" || isWorkspaceAdmin
                return (
                  <li key={entry.id} className="flex items-start gap-2.5 px-3 py-2.5">
                    <IdentityAvatar name={subject.name} kind={subject.kind} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-[13px] font-medium text-foreground">
                          {subject.name}
                        </span>
                        {canModify ? (
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  aria-label={`Remove ${entry.capability.replace("_", " ")} rule for ${subject.name}`}
                                  data-agent-confirm="Removes this access rule"
                                  onClick={() => void removeRule(entry.id)}
                                  disabled={pending}
                                  className="-mt-0.5 shrink-0 text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2Icon />
                                </Button>
                              }
                            />
                            <TooltipContent>Remove rule</TooltipContent>
                          </Tooltip>
                        ) : null}
                      </div>
                      <p className="truncate text-[11.5px] text-muted-foreground">
                        {subject.meta}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <CapabilityBadge value={entry.capability} />
                        {canModify ? (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => void toggleRuleEffect(entry)}
                            title={`Switch to ${entry.effect === "allow" ? "Deny" : "Allow"}`}
                            className="rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <EffectBadge effect={entry.effect} />
                          </button>
                        ) : (
                          <EffectBadge effect={entry.effect} />
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="mt-5" aria-labelledby="inherited-heading">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="inherited-heading" className="text-[13px] font-semibold text-foreground">
                Inherited rules
              </h2>
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                Rules from parent folders, nearest first.
              </p>
            </div>
            {hasParent ? (
              <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <span>Inherit from parent</span>
                <Switch
                  checked={inherit}
                  disabled={pending}
                  onCheckedChange={(checked) => setInheritPrompt(Boolean(checked))}
                  aria-label="Inherit from parent"
                />
              </label>
            ) : null}
          </div>
          {!inherit && hasParent ? (
            <p className="mt-2 flex items-start gap-2 rounded-lg border border-warning/35 bg-warning/5 px-2.5 py-2 text-xs leading-4 text-muted-foreground">
              <LockIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
              Inheritance is off. Only rules on this {item.kind} apply; grants from parent folders
              are ignored.
            </p>
          ) : null}
          {inherited.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {hasParent ? "No rules on parent folders." : "This is the workspace root."}
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {inherited.map((ancestor) => (
                <div
                  key={ancestor.id}
                  className="rounded-lg border border-border bg-background px-3 py-2.5"
                >
                  <div className="flex items-center gap-1.5">
                    <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
                      {ancestor.name}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {ancestor.entries.length} {ancestor.entries.length === 1 ? "rule" : "rules"}
                    </span>
                  </div>
                  {ancestor.entries.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">No direct rules</p>
                  ) : (
                    <ul className="mt-2 space-y-1.5">
                      {ancestor.entries.map((entry) => {
                        const subject = principal(entry, users, groups)
                        return (
                          <li key={entry.id} className="flex items-center gap-1.5">
                            <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                              {subject.name}
                            </span>
                            <CapabilityBadge value={entry.capability} />
                            <EffectBadge effect={entry.effect} />
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="add-rule" className="mt-5 scroll-mt-4">
          <h2 className="text-[13px] font-semibold text-foreground">Add a rule</h2>
          <form
            onSubmit={addRule}
            className="mt-2 rounded-lg border border-border bg-background p-3"
          >
            <Field name="principal">
              <FieldLabel className="text-xs text-muted-foreground">User or group</FieldLabel>
              <Select
                value={principalValue || undefined}
                onValueChange={(value) => setPrincipalValue(value ?? "")}
              >
                <SelectTrigger aria-label="User or group" className="mt-1 h-8 w-full text-xs">
                  <SelectValue placeholder="Choose a user, AI agent, or group" />
                </SelectTrigger>
                <SelectContent>
                  {users.map((user) => (
                    <SelectItem key={user.id} value={`user:${user.id}`}>
                      {user.name}
                      {user.isAgent ? " · AI agent" : ""} · {user.email}
                    </SelectItem>
                  ))}
                  {groups.map((group) => (
                    <SelectItem key={group.id} value={`group:${group.id}`}>
                      Group · {group.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Field name="capability">
                <FieldLabel className="text-xs text-muted-foreground">Capability</FieldLabel>
                <Select
                  value={capability}
                  onValueChange={(value) => setCapability(value ?? "view")}
                >
                  <SelectTrigger aria-label="Capability" className="mt-1 h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="view">View</SelectItem>
                    <SelectItem value="edit">Edit</SelectItem>
                    {isWorkspaceAdmin ? (
                      <SelectItem value="manage_access">Manage access</SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
              </Field>
              <Field name="effect">
                <FieldLabel className="text-xs text-muted-foreground">Effect</FieldLabel>
                <Select
                  value={effect}
                  onValueChange={(value) => setEffect(value === "deny" ? "deny" : "allow")}
                >
                  <SelectTrigger aria-label="Effect" className="mt-1 h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="allow">Allow</SelectItem>
                    <SelectItem value="deny">Deny</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {actionError ? (
              <p role="alert" className="mt-2.5 text-xs leading-4 text-destructive">
                {actionError}
              </p>
            ) : null}
            <Button
              type="submit"
              size="sm"
              className="mt-3 h-8 w-full rounded-[6px] bg-primary text-[13px] font-medium text-primary-foreground hover:bg-primary/90"
              disabled={pending}
            >
              {pending ? "Saving…" : "Add rule"}
            </Button>
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
              Manage access is separate from editing. Rules that increase your own effective access
              are rejected by the server.
            </p>
          </form>
        </section>
      </div>

      <AlertDialog
        open={inheritPrompt !== null}
        onOpenChange={(open) => {
          if (!open) setInheritPrompt(null)
        }}
      >
        <AlertDialogContent className="bg-panel">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {inheritPrompt === false
                ? "Stop inheriting from parent?"
                : "Resume inheriting from parent?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {inheritPrompt === false
                ? `Only direct rules on this ${item.kind} will apply. People, groups, and agents who rely on a parent folder grant can lose access immediately.`
                : `Rules from parent folders will apply to this ${item.kind} again whenever no direct rule overrides them.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (inheritPrompt !== null) void changeInheritance(inheritPrompt)
              }}
            >
              {inheritPrompt === false ? "Turn off inheritance" : "Turn on inheritance"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
