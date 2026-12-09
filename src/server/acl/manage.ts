import { randomUUID } from "node:crypto"

import {
  addWorkspaceAdmin,
  deleteAclEntry,
  getAclEntryById,
  getGroup,
  getItem,
  getWorkspaceById,
  getUserById,
  insertAclEntry,
  insertAudit,
  removeWorkspaceAdmin,
  setItemInherit,
  setItemRequireApproval,
  type AclEntryRow,
  type ItemRow,
} from "@/server/db/repo"
import type { Actor } from "@/server/auth/actor"
import {
  effectiveEdit,
  effectiveManage,
  effectiveView,
  loadAclContext,
  requireManage,
  type AclContext,
  type Capability,
} from "@/server/acl/resolve"
import { ForbiddenError, InvalidInputError, NotFoundError } from "@/server/errors"

export type AclRuleInput = {
  principalType: "user" | "group"
  principalId: string
  capability: Capability
  effect: "allow" | "deny"
}

function subtreeItems(ctx: AclContext, rootId: string): ItemRow[] {
  const result: ItemRow[] = []
  const stack = [rootId]
  const seen = new Set<string>()
  while (stack.length > 0) {
    const id = stack.pop()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const item = ctx.items.get(id)
    if (!item) continue
    result.push(item)
    for (const child of ctx.children.get(id) ?? []) stack.push(child.id)
  }
  return result
}

function cloneWithEntry(ctx: AclContext, entry: AclEntryRow): AclContext {
  const entriesByItem = new Map(ctx.entriesByItem)
  const existing = (entriesByItem.get(entry.item_id) ?? []).filter(
    (candidate) =>
      !(
        candidate.principal_type === entry.principal_type &&
        candidate.principal_id === entry.principal_id &&
        candidate.capability === entry.capability
      )
  )
  entriesByItem.set(entry.item_id, [...existing, entry])
  return { ...ctx, entriesByItem }
}

function cloneWithoutEntry(ctx: AclContext, entryId: string): AclContext {
  const entriesByItem = new Map<string, AclEntryRow[]>()
  for (const [itemId, entries] of ctx.entriesByItem) {
    entriesByItem.set(
      itemId,
      entries.filter((entry) => entry.id !== entryId)
    )
  }
  return { ...ctx, entriesByItem }
}

function assertNoSelfEscalation(
  before: AclContext,
  after: AclContext,
  rootId: string
): void {
  for (const item of subtreeItems(before, rootId)) {
    const beforeAccess = {
      view: effectiveView(before, item.id).allowed,
      edit: effectiveEdit(before, item.id).allowed,
      manage_access: effectiveManage(before, item.id).allowed,
    }
    const afterAccess = {
      view: effectiveView(after, item.id).allowed,
      edit: effectiveEdit(after, item.id).allowed,
      manage_access: effectiveManage(after, item.id).allowed,
    }
    for (const capability of ["view", "edit", "manage_access"] as const) {
      if (!beforeAccess[capability] && afterAccess[capability]) {
        throw new ForbiddenError("This change would increase your own access")
      }
    }
  }
}

function assertCanChangeCapability(actor: Actor, ctx: AclContext, capability: Capability): void {
  if (capability === "manage_access" && !ctx.isWorkspaceAdmin) {
    throw new ForbiddenError("Only a workspace administrator can change manage_access")
  }
}

export function addAclRule(actor: Actor, itemId: string, input: AclRuleInput): AclEntryRow {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireManage(ctx, itemId)
  assertCanChangeCapability(actor, ctx, input.capability)

  if (input.principalType === "user" && !getUserById(input.principalId)) {
    throw new InvalidInputError("Unknown user")
  }
  if (input.principalType === "group" && !getGroup(input.principalId)) {
    throw new InvalidInputError("Unknown group")
  }

  const entry: AclEntryRow = {
    id: randomUUID(),
    item_id: itemId,
    principal_type: input.principalType,
    principal_id: input.principalId,
    capability: input.capability,
    effect: input.effect,
    created_by: actor.userId,
    created_at: new Date().toISOString(),
  }
  const after = cloneWithEntry(ctx, entry)
  assertNoSelfEscalation(ctx, after, itemId)

  insertAclEntry({
    id: entry.id,
    itemId,
    principalType: entry.principal_type,
    principalId: entry.principal_id,
    capability: entry.capability,
    effect: entry.effect,
    createdBy: actor.userId,
  })
  insertAudit({
    actorUserId: actor.userId,
    actorType: actor.user.is_agent ? "agent" : "user",
    action: "acl.rule.set",
    targetType: "item",
    targetId: itemId,
    detail: {
      principalType: input.principalType,
      principalId: input.principalId,
      capability: input.capability,
      effect: input.effect,
    },
  })
  return entry
}

export function removeAclRule(actor: Actor, entryId: string): void {
  const entry = getAclEntryById(entryId)
  if (!entry) throw new NotFoundError()
  const item = getItem(entry.item_id)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireManage(ctx, item.id)
  assertCanChangeCapability(actor, ctx, entry.capability)

  const after = cloneWithoutEntry(ctx, entryId)
  assertNoSelfEscalation(ctx, after, item.id)

  deleteAclEntry(entryId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: actor.user.is_agent ? "agent" : "user",
    action: "acl.rule.delete",
    targetType: "item",
    targetId: item.id,
    detail: {
      principalType: entry.principal_type,
      principalId: entry.principal_id,
      capability: entry.capability,
      effect: entry.effect,
    },
  })
}

export function setInheritance(actor: Actor, itemId: string, inherit: boolean): void {
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireManage(ctx, item.id)

  const after: AclContext = {
    ...ctx,
    items: new Map(ctx.items),
  }
  const updated = { ...item, inherit_acl: inherit ? 1 : 0 }
  after.items.set(item.id, updated)
  assertNoSelfEscalation(ctx, after, item.id)

  setItemInherit(item.id, inherit)
  insertAudit({
    actorUserId: actor.userId,
    actorType: actor.user.is_agent ? "agent" : "user",
    action: "acl.inheritance.set",
    targetType: "item",
    targetId: item.id,
    detail: { inherit },
  })
}

export function setApprovalPolicy(
  actor: Actor,
  itemId: string,
  requireApproval: boolean
): void {
  if (actor.user.is_agent) {
    throw new ForbiddenError("AI agents cannot change approval protection policy")
  }
  const item = getItem(itemId)
  if (!item) throw new NotFoundError()
  const ctx = loadAclContext(actor.userId, item.workspace_id)
  requireManage(ctx, item.id)

  setItemRequireApproval(item.id, requireApproval)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "policy.approval.set",
    targetType: "item",
    targetId: item.id,
    detail: { requireApproval },
  })
}

export function assignWorkspaceAdmin(actor: Actor, workspaceId: string, userId: string): void {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can assign workspace administrators")
  const workspace = getWorkspaceById(workspaceId)
  if (!workspace) throw new NotFoundError()
  const user = getUserById(userId)
  if (!user) throw new InvalidInputError("Unknown user")
  addWorkspaceAdmin(workspaceId, userId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "workspace.admin.add",
    targetType: "workspace",
    targetId: workspaceId,
    detail: { userId },
  })
}

export function unassignWorkspaceAdmin(actor: Actor, workspaceId: string, userId: string): void {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can remove workspace administrators")
  removeWorkspaceAdmin(workspaceId, userId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "workspace.admin.remove",
    targetType: "workspace",
    targetId: workspaceId,
    detail: { userId },
  })
}
