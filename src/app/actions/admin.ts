"use server"

import { revalidatePath } from "next/cache"

import { actionFailure, type ActionResult } from "@/app/actions/shared"
import { pageActor } from "@/server/auth/current"
import {
  changeGroupMembership,
  createAccount,
  createTeamGroup,
  createTeamWorkspace,
  deactivateAccount,
  mintToken,
  promoteAccount,
  revokeApiToken,
} from "@/server/admin"
import { assignWorkspaceAdmin, unassignWorkspaceAdmin } from "@/server/acl/manage"

export async function createUserAction(input: {
  email: string
  name: string
  password?: string
  isAdmin?: boolean
  isAgent?: boolean
}): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await pageActor()
    const id = await createAccount(actor, input)
    revalidatePath("/", "layout")
    return { ok: true, id }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function setUserActiveAction(
  userId: string,
  active: boolean
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    deactivateAccount(actor, userId, active)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function promoteUserAction(
  userId: string,
  isAdmin: boolean
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    promoteAccount(actor, userId, isAdmin)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function createGroupAction(name: string): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await pageActor()
    const id = createTeamGroup(actor, name)
    revalidatePath("/", "layout")
    return { ok: true, id }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function setMembershipAction(
  groupId: string,
  userId: string,
  member: boolean
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    changeGroupMembership(actor, groupId, userId, member)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function createWorkspaceAction(
  name: string,
  adminUserIds: string[]
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const actor = await pageActor()
    const result = await createTeamWorkspace(actor, { name, adminUserIds })
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function assignWorkspaceAdminAction(
  workspaceId: string,
  userId: string
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    assignWorkspaceAdmin(actor, workspaceId, userId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function unassignWorkspaceAdminAction(
  workspaceId: string,
  userId: string
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    unassignWorkspaceAdmin(actor, workspaceId, userId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function mintTokenAction(input: {
  ownerUserId: string
  name: string
  scope?: "read" | "write"
  days: number
  draftFolderId?: string
}): Promise<
  ActionResult<{
    token: string
    id: string
    scope: "read" | "write"
    expiresAt: string
    draftFolderId?: string
  }>
> {
  try {
    const actor = await pageActor()
    const result = mintToken(actor, input)
    revalidatePath("/", "layout")
    return {
      ok: true,
      token: result.raw,
      id: result.id,
      scope: result.scope,
      expiresAt: result.expiresAt,
      ...(result.draftFolderId ? { draftFolderId: result.draftFolderId } : {}),
    }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}

export async function revokeTokenAction(
  tokenId: string
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    revokeApiToken(actor, tokenId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:admin]", error)
  }
}
