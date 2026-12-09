import {
  isWorkspaceAdmin,
  listAclEntries,
  listUserGroups,
  listUsers,
  listWorkspaceAcl,
  listWorkspaceItems,
  type AclEntryRow,
  type ItemRow,
} from "@/server/db/repo"
import { ForbiddenError, NotFoundError } from "@/server/errors"

export type Capability = "view" | "edit" | "manage_access"

export type DecisionReason =
  | { kind: "workspace_admin"; capability: Capability }
  | {
      kind: "rule"
      itemId: string
      itemName: string
      effect: "allow" | "deny"
      distance: number
      principals?: Array<{
        principalType: "user" | "group"
        principalId: string
        effect: "allow" | "deny"
      }>
    }
  | {
      kind: "inheritance_cutoff"
      itemId: string
      itemName: string
      distance: number
    }
  | { kind: "default_deny" }
  | {
      kind: "ancestor_denied"
      itemId: string
      itemName: string
      decision: DecisionReason
    }
  | { kind: "requires_view"; view: DecisionReason }

export type Decision = {
  allowed: boolean
  reason: DecisionReason
}

export type EffectiveAccess = {
  itemId: string
  view: Decision
  edit: Decision
  manage_access: Decision
}

export type AclContext = {
  workspaceId: string
  userId: string
  isWorkspaceAdmin: boolean
  groupIds: Set<string>
  items: Map<string, ItemRow>
  children: Map<string | null, ItemRow[]>
  entriesByItem: Map<string, AclEntryRow[]>
}

export function loadAclContext(userId: string, workspaceId: string): AclContext {
  const items = listWorkspaceItems(workspaceId)
  const children = new Map<string | null, ItemRow[]>()
  const byId = new Map<string, ItemRow>()
  for (const item of items) {
    byId.set(item.id, item)
    const key = item.parent_id
    const list = children.get(key) ?? []
    list.push(item)
    children.set(key, list)
  }
  for (const list of children.values()) {
    list.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    })
  }
  const entriesByItem = new Map<string, AclEntryRow[]>()
  for (const entry of listWorkspaceAcl(workspaceId)) {
    const list = entriesByItem.get(entry.item_id) ?? []
    list.push(entry)
    entriesByItem.set(entry.item_id, list)
  }
  return {
    workspaceId,
    userId,
    isWorkspaceAdmin: isWorkspaceAdmin(workspaceId, userId),
    groupIds: new Set(listUserGroups(userId).map((group) => group.id)),
    items: byId,
    children,
    entriesByItem,
  }
}

function matches(entry: AclEntryRow, ctx: AclContext): boolean {
  if (entry.principal_type === "user") return entry.principal_id === ctx.userId
  return ctx.groupIds.has(entry.principal_id)
}

function rawDecision(
  ctx: AclContext,
  itemId: string,
  capability: Capability
): Decision | null {
  const start = ctx.items.get(itemId)
  if (!start) return null

  if (ctx.isWorkspaceAdmin && (capability === "view" || capability === "manage_access")) {
    return { allowed: true, reason: { kind: "workspace_admin", capability } }
  }

  let current: ItemRow | undefined = start
  let distance = 0
  const visited = new Set<string>()

  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    const entries = (ctx.entriesByItem.get(current.id) ?? []).filter(
      (entry) => entry.capability === capability && matches(entry, ctx)
    )
    if (entries.length > 0) {
      const denied = entries.some((entry) => entry.effect === "deny")
      const effect = denied ? "deny" : "allow"
      return {
        allowed: !denied,
        reason: {
          kind: "rule",
          itemId: current.id,
          itemName: current.name,
          effect,
          distance,
          principals: entries
            .filter((entry) => entry.effect === effect)
            .map((entry) => ({
              principalType: entry.principal_type,
              principalId: entry.principal_id,
              effect: entry.effect,
            })),
        },
      }
    }
    if (current.inherit_acl === 0) {
      return {
        allowed: false,
        reason: {
          kind: "inheritance_cutoff",
          itemId: current.id,
          itemName: current.name,
          distance,
        },
      }
    }
    current = current.parent_id ? ctx.items.get(current.parent_id) : undefined
    distance += 1
  }

  return { allowed: false, reason: { kind: "default_deny" } }
}

function rawViewChain(ctx: AclContext, itemId: string): Decision {
  const own = rawDecision(ctx, itemId, "view")
  if (!own) return { allowed: false, reason: { kind: "default_deny" } }
  if (!own.allowed) return own

  const current = ctx.items.get(itemId)
  let parentId = current?.parent_id ?? null
  while (parentId) {
    const ancestor = ctx.items.get(parentId)
    if (!ancestor) break
    const decision = rawDecision(ctx, ancestor.id, "view")
    if (!decision || !decision.allowed) {
      return {
        allowed: false,
        reason: {
          kind: "ancestor_denied",
          itemId: ancestor.id,
          itemName: ancestor.name,
          decision: decision?.reason ?? { kind: "default_deny" },
        },
      }
    }
    parentId = ancestor.parent_id
  }
  return own
}

export function effectiveView(ctx: AclContext, itemId: string): Decision {
  return rawViewChain(ctx, itemId)
}

export function effectiveEdit(ctx: AclContext, itemId: string): Decision {
  const view = rawViewChain(ctx, itemId)
  if (!view.allowed) return { allowed: false, reason: view.reason }
  const edit = rawDecision(ctx, itemId, "edit")
  if (!edit) return { allowed: false, reason: { kind: "default_deny" } }
  if (!edit.allowed) return edit
  return { allowed: true, reason: edit.reason }
}

export function effectiveManage(ctx: AclContext, itemId: string): Decision {
  const manage = rawDecision(ctx, itemId, "manage_access")
  return manage ?? { allowed: false, reason: { kind: "default_deny" } }
}

export function effectiveAccess(ctx: AclContext, itemId: string): EffectiveAccess {
  return {
    itemId,
    view: effectiveView(ctx, itemId),
    edit: effectiveEdit(ctx, itemId),
    manage_access: effectiveManage(ctx, itemId),
  }
}

export function canView(ctx: AclContext, itemId: string): boolean {
  return effectiveView(ctx, itemId).allowed
}

export function canEdit(ctx: AclContext, itemId: string): boolean {
  return effectiveEdit(ctx, itemId).allowed
}

export function canManage(ctx: AclContext, itemId: string): boolean {
  return effectiveManage(ctx, itemId).allowed
}

export type ApprovalPolicy = {
  required: boolean
  direct: boolean
  sourceItemId: string | null
  sourceItemName: string | null
}

/**
 * Resolves whether proposal-only approval protection applies to an item.
 * Protection on any ancestor folder protects all descendant items unconditionally.
 */
export function resolveApprovalPolicy(ctx: AclContext, itemId: string): ApprovalPolicy {
  const start = ctx.items.get(itemId)
  if (!start) {
    return { required: false, direct: false, sourceItemId: null, sourceItemName: null }
  }
  const direct = start.require_approval === 1
  if (direct) {
    return {
      required: true,
      direct: true,
      sourceItemId: start.id,
      sourceItemName: start.name,
    }
  }
  let parentId = start.parent_id
  const visited = new Set<string>([start.id])
  while (parentId && !visited.has(parentId)) {
    visited.add(parentId)
    const ancestor = ctx.items.get(parentId)
    if (!ancestor) break
    if (ancestor.require_approval === 1) {
      return {
        required: true,
        direct: false,
        sourceItemId: ancestor.id,
        sourceItemName: ancestor.name,
      }
    }
    parentId = ancestor.parent_id
  }
  return { required: false, direct: false, sourceItemId: null, sourceItemName: null }
}

/**
 * Determines whether a human actor has authority to approve & publish proposals for an item.
 * AI agents can never approve proposals; approvers must be able to view the item and either
 * hold manage_access on it or be a workspace administrator.
 */
export function canApproveProposals(
  ctx: AclContext,
  itemId: string,
  isAgent: boolean
): boolean {
  if (isAgent) return false
  if (!effectiveView(ctx, itemId).allowed) return false
  return ctx.isWorkspaceAdmin || effectiveManage(ctx, itemId).allowed
}

export function requireItem(ctx: AclContext, itemId: string): ItemRow {
  const item = ctx.items.get(itemId)
  if (!item) throw new NotFoundError()
  return item
}

export function requireView(ctx: AclContext, itemId: string): ItemRow {
  const item = ctx.items.get(itemId)
  if (!item || !effectiveView(ctx, itemId).allowed) throw new NotFoundError()
  return item
}

export function requireEdit(ctx: AclContext, itemId: string): ItemRow {
  const item = ctx.items.get(itemId)
  if (!item) throw new NotFoundError()
  const view = effectiveView(ctx, itemId)
  if (!view.allowed) throw new NotFoundError()
  const edit = effectiveEdit(ctx, itemId)
  if (!edit.allowed) throw new ForbiddenError("You can view this item but not edit it")
  return item
}

export function requireManage(ctx: AclContext, itemId: string): ItemRow {
  const item = ctx.items.get(itemId)
  if (!item) throw new NotFoundError()
  if (effectiveManage(ctx, itemId).allowed) return item
  if (effectiveView(ctx, itemId).allowed) {
    throw new ForbiddenError("You do not manage access for this item")
  }
  throw new NotFoundError()
}

export function visibleItems(ctx: AclContext): ItemRow[] {
  return [...ctx.items.values()].filter((item) => effectiveView(ctx, item.id).allowed)
}

export function isDescendantOrSelf(ctx: AclContext, itemId: string, ancestorId: string): boolean {
  let current: ItemRow | undefined = ctx.items.get(itemId)
  const visited = new Set<string>()
  while (current && !visited.has(current.id)) {
    if (current.id === ancestorId) return true
    visited.add(current.id)
    current = current.parent_id ? ctx.items.get(current.parent_id) : undefined
  }
  return false
}

export function ancestorsOf(ctx: AclContext, itemId: string): ItemRow[] {
  const result: ItemRow[] = []
  let current: ItemRow | undefined = ctx.items.get(itemId)
  while (current?.parent_id) {
    const parent = ctx.items.get(current.parent_id)
    if (!parent) break
    result.push(parent)
    current = parent
  }
  return result
}

export function explainAccess(ctx: AclContext, itemId: string): {
  item: ItemRow
  direct: AclEntryRow[]
  inherited: Array<{ item: ItemRow; entries: AclEntryRow[] }>
  effective: EffectiveAccess
} {
  const item = requireItem(ctx, itemId)
  const inherited = ancestorsOf(ctx, itemId).map((ancestor) => ({
    item: ancestor,
    entries: listAclEntries(ancestor.id),
  }))
  return {
    item,
    direct: listAclEntries(itemId),
    inherited,
    effective: effectiveAccess(ctx, itemId),
  }
}

export type NewFileAccessPreview = {
  userId: string
  name: string
  email: string
  isAgent: boolean
  canView: boolean
  canEdit: boolean
  viewReason: DecisionReason
  editReason: DecisionReason
}

/**
 * Predict exact effective access for every active user and AI agent on a newly created
 * document inside `folderId` (which starts with `inherit_acl = 1` and no direct rules).
 */
export function previewNewFileAccess(
  workspaceId: string,
  folderId: string
): NewFileAccessPreview[] {
  const items = listWorkspaceItems(workspaceId)
  const byId = new Map<string, ItemRow>()
  const children = new Map<string | null, ItemRow[]>()
  for (const item of items) {
    byId.set(item.id, item)
    const list = children.get(item.parent_id) ?? []
    list.push(item)
    children.set(item.parent_id, list)
  }
  const folder = byId.get(folderId)
  if (!folder || folder.kind !== "folder") return []

  const syntheticId = "__preview_new_document__"
  const syntheticChild: ItemRow = {
    id: syntheticId,
    workspace_id: workspaceId,
    parent_id: folder.id,
    kind: "document",
    name: "new-document.md",
    path: folder.path ? `${folder.path}/new-document.md` : "new-document.md",
    path_key: folder.path_key ? `${folder.path_key}/new-document.md` : "new-document.md",
    inherit_acl: 1,
    require_approval: 0,
    created_at: folder.created_at,
    updated_at: folder.updated_at,
  }
  byId.set(syntheticId, syntheticChild)

  const entriesByItem = new Map<string, AclEntryRow[]>()
  for (const entry of listWorkspaceAcl(workspaceId)) {
    const list = entriesByItem.get(entry.item_id) ?? []
    list.push(entry)
    entriesByItem.set(entry.item_id, list)
  }

  const activeUsers = listUsers().filter((user) => user.active === 1)
  const rows: NewFileAccessPreview[] = activeUsers.map((user) => {
    const userCtx: AclContext = {
      workspaceId,
      userId: user.id,
      isWorkspaceAdmin: isWorkspaceAdmin(workspaceId, user.id),
      groupIds: new Set(listUserGroups(user.id).map((group) => group.id)),
      items: byId,
      children,
      entriesByItem,
    }
    const view = effectiveView(userCtx, syntheticId)
    const edit = effectiveEdit(userCtx, syntheticId)
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      isAgent: user.is_agent === 1,
      canView: view.allowed,
      canEdit: edit.allowed,
      viewReason: view.reason,
      editReason: edit.reason,
    }
  })

  // Sort predictably: agents & editors first, then readers, then hidden accounts.
  rows.sort((a, b) => {
    const rank = (r: NewFileAccessPreview) => (r.canEdit ? 0 : r.canView ? 1 : 2)
    const rDiff = rank(a) - rank(b)
    if (rDiff !== 0) return rDiff
    if (a.isAgent !== b.isAgent) return a.isAgent ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  })

  return rows
}
