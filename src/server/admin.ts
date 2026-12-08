import { randomUUID } from "node:crypto"

import type { Actor } from "@/server/auth/actor"
import { addAclRule } from "@/server/acl/manage"
import { effectiveEdit, effectiveView, loadAclContext } from "@/server/acl/resolve"
import { createApiToken, revokeToken } from "@/server/auth/tokens"
import { hashPassword } from "@/server/auth/password"
import { config, workspaceRepoDir } from "@/server/config"
import {
  addGroupMember,
  addWorkspaceAdmin,
  createGroup,
  createUser,
  createWorkspace,
  deleteUserSessions,
  getItem,
  getTokenById,
  getWorkspaceBySlug,
  insertAudit,
  insertItem,
  listUserGroups,
  removeGroupMember,
  setUserActive,
  setUserAdmin,
  getUserById,
  getUserByEmail,
} from "@/server/db/repo"
import { initRepo } from "@/server/documents/git"
import {
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
} from "@/server/errors"

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
}

export async function createAccount(
  actor: Actor,
  input: {
    email: string
    name: string
    password?: string
    isAdmin?: boolean
    isAgent?: boolean
  }
): Promise<string> {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can create accounts")
  const email = input.email.trim().toLowerCase()
  if (!email.includes("@")) throw new InvalidInputError("Enter a valid email address")
  if (getUserByEmail(email)) throw new InvalidInputError("An account with that email already exists")
  if (!input.isAgent && !input.password) throw new InvalidInputError("A password is required for a person")
  const id = randomUUID()
  const passwordHash = input.isAgent ? null : await hashPassword(input.password ?? "")
  createUser({
    id,
    email,
    name: input.name.trim() || email,
    passwordHash,
    isAgent: input.isAgent,
    isAdmin: input.isAdmin,
  })
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "account.create",
    targetType: "user",
    targetId: id,
    detail: { isAgent: Boolean(input.isAgent), isAdmin: Boolean(input.isAdmin) },
  })
  return id
}

export function deactivateAccount(actor: Actor, userId: string, active: boolean): void {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can change accounts")
  if (actor.userId === userId) throw new InvalidInputError("You cannot deactivate your own account")
  if (!getUserById(userId)) throw new NotFoundError()
  setUserActive(userId, active)
  if (!active) deleteUserSessions(userId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: active ? "account.activate" : "account.deactivate",
    targetType: "user",
    targetId: userId,
  })
}

export function promoteAccount(actor: Actor, userId: string, isAdmin: boolean): void {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can change accounts")
  if (actor.userId === userId) throw new InvalidInputError("You cannot change your own role")
  if (!getUserById(userId)) throw new NotFoundError()
  setUserAdmin(userId, isAdmin)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: isAdmin ? "account.promote" : "account.demote",
    targetType: "user",
    targetId: userId,
  })
}

export function createTeamGroup(actor: Actor, name: string): string {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can create groups")
  const trimmed = name.trim()
  if (!trimmed) throw new InvalidInputError("Group name is required")
  const id = randomUUID()
  createGroup(id, trimmed)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "group.create",
    targetType: "group",
    targetId: id,
    detail: { name: trimmed },
  })
  return id
}

export function changeGroupMembership(
  actor: Actor,
  groupId: string,
  userId: string,
  member: boolean
): void {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can change memberships")
  if (!getUserById(userId)) throw new NotFoundError()
  if (member) addGroupMember(groupId, userId)
  else removeGroupMember(groupId, userId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: member ? "group.member.add" : "group.member.remove",
    targetType: "group",
    targetId: groupId,
    detail: { userId },
  })
}

export async function createTeamWorkspace(
  actor: Actor,
  input: { name: string; adminUserIds?: string[] }
): Promise<{ id: string; slug: string }> {
  if (!actor.user.is_admin) throw new ForbiddenError("Only an organization administrator can create workspaces")
  const name = input.name.trim()
  if (!name) throw new InvalidInputError("Workspace name is required")
  const base = slugify(name) || "workspace"
  let slug = base
  let attempt = 2
  while (getWorkspaceBySlug(slug)) {
    slug = `${base}-${attempt}`
    attempt += 1
  }
  for (const userId of input.adminUserIds ?? []) {
    if (!getUserById(userId)) throw new InvalidInputError("Unknown workspace administrator")
  }
  const id = randomUUID()
  createWorkspace({ id, name, slug })
  insertItem({
    id: randomUUID(),
    workspaceId: id,
    parentId: null,
    kind: "folder",
    name,
    path: "",
    pathKey: "",
  })
  await initRepo(workspaceRepoDir(id))
  for (const userId of input.adminUserIds ?? []) {
    if (!getUserById(userId)) throw new InvalidInputError("Unknown workspace administrator")
    addWorkspaceAdmin(id, userId)
  }
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "workspace.create",
    targetType: "workspace",
    targetId: id,
    detail: { slug, admins: input.adminUserIds ?? [] },
  })
  return { id, slug }
}

export function mintToken(
  actor: Actor,
  input: {
    ownerUserId: string
    name: string
    scope?: "read" | "write"
    days: number
    draftFolderId?: string
  }
): { raw: string; id: string; scope: "read" | "write"; expiresAt: string; draftFolderId?: string } {
  const owner = getUserById(input.ownerUserId)
  if (!owner) throw new NotFoundError()
  if (actor.userId !== owner.id && !actor.user.is_admin) {
    throw new ForbiddenError("You can only create tokens for yourself")
  }
  if (owner.is_agent && !actor.user.is_admin) {
    throw new ForbiddenError("Only an organization administrator can mint agent tokens")
  }
  // Default to read-only credentials unless write scope is explicitly requested.
  const scope: "read" | "write" = input.scope === "write" ? "write" : "read"

  let grantedFolderId: string | undefined
  if (input.draftFolderId) {
    if (scope !== "write") {
      throw new InvalidInputError("A target draft folder only applies to write-scoped tokens")
    }
    const folder = getItem(input.draftFolderId)
    if (!folder || folder.kind !== "folder") {
      throw new InvalidInputError("Choose a valid draft folder")
    }
    const ownerCtxBefore = loadAclContext(owner.id, folder.workspace_id)
    if (!effectiveView(ownerCtxBefore, folder.id).allowed) {
      addAclRule(actor, folder.id, {
        principalType: "user",
        principalId: owner.id,
        capability: "view",
        effect: "allow",
      })
    }
    addAclRule(actor, folder.id, {
      principalType: "user",
      principalId: owner.id,
      capability: "edit",
      effect: "allow",
    })
    const ownerCtxAfter = loadAclContext(owner.id, folder.workspace_id)
    if (!effectiveEdit(ownerCtxAfter, folder.id).allowed) {
      throw new InvalidInputError(
        `Granted edit on ${folder.name}, but a parent folder still hides it from ${owner.name}. Grant view on parent folders first.`
      )
    }
    grantedFolderId = folder.id
  }

  const days = Math.min(Math.max(Math.trunc(input.days), 1), config.tokenMaxDays)
  const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString()
  const { raw, token } = createApiToken({
    ownerUserId: owner.id,
    name: input.name.trim() || scope,
    scopes: scope,
    expiresAt,
    createdBy: actor.userId,
  })
  insertAudit({
    actorUserId: actor.userId,
    actorType: actor.user.is_agent ? "agent" : "user",
    action: "token.create",
    targetType: "token",
    targetId: token.id,
    detail: {
      ownerUserId: owner.id,
      ownerIsAgent: owner.is_agent === 1,
      scope,
      days,
      ...(grantedFolderId ? { draftFolderId: grantedFolderId } : {}),
    },
  })
  return { raw, id: token.id, scope, expiresAt, ...(grantedFolderId ? { draftFolderId: grantedFolderId } : {}) }
}

export function revokeApiToken(actor: Actor, tokenId: string): void {
  const token = getTokenById(tokenId)
  if (!token) throw new NotFoundError()
  if (token.owner_user_id !== actor.userId && !actor.user.is_admin) {
    throw new ForbiddenError("You can only revoke your own tokens")
  }
  revokeToken(tokenId)
  insertAudit({
    actorUserId: actor.userId,
    actorType: "user",
    action: "token.revoke",
    targetType: "token",
    targetId: tokenId,
    detail: { ownerUserId: token.owner_user_id },
  })
}

export function userGroupsFor(userId: string): string[] {
  return listUserGroups(userId).map((group) => group.id)
}
