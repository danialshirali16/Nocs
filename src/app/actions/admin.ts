"use server"

import { revalidatePath } from "next/cache"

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
import { isAppError } from "@/server/errors"

type Result<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: string; message: string } }

function failure(error: unknown): { ok: false; error: { code: string; message: string } } {
  if (isAppError(error)) return { ok: false, error: { code: error.code, message: error.message } }
  console.error("[folio:admin]", error)
  return { ok: false, error: { code: "internal_error", message: "Something went wrong" } }
}

export async function createUserAction(input: {
  email: string
  name: string
  password?: string
  isAdmin?: boolean
  isAgent?: boolean
}): Promise<Result<{ id: string }>> {
  try {
    const actor = await pageActor()
    const id = await createAccount(actor, input)
    revalidatePath("/", "layout")
    return { ok: true, id }
  } catch (error) {
    return failure(error)
  }
}

export async function setUserActiveAction(userId: string, active: boolean): Promise<Result> {
  try {
    const actor = await pageActor()
    deactivateAccount(actor, userId, active)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function promoteUserAction(userId: string, isAdmin: boolean): Promise<Result> {
  try {
    const actor = await pageActor()
    promoteAccount(actor, userId, isAdmin)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function createGroupAction(name: string): Promise<Result<{ id: string }>> {
  try {
    const actor = await pageActor()
    const id = createTeamGroup(actor, name)
    revalidatePath("/", "layout")
    return { ok: true, id }
  } catch (error) {
    return failure(error)
  }
}

export async function setMembershipAction(
  groupId: string,
  userId: string,
  member: boolean
): Promise<Result> {
  try {
    const actor = await pageActor()
    changeGroupMembership(actor, groupId, userId, member)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function createWorkspaceAction(
  name: string,
  adminUserIds: string[]
): Promise<Result<{ id: string; slug: string }>> {
  try {
    const actor = await pageActor()
    const result = await createTeamWorkspace(actor, { name, adminUserIds })
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function assignWorkspaceAdminAction(
  workspaceId: string,
  userId: string
): Promise<Result> {
  try {
    const actor = await pageActor()
    assignWorkspaceAdmin(actor, workspaceId, userId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function unassignWorkspaceAdminAction(
  workspaceId: string,
  userId: string
): Promise<Result> {
  try {
    const actor = await pageActor()
    unassignWorkspaceAdmin(actor, workspaceId, userId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function mintTokenAction(input: {
  ownerUserId: string
  name: string
  scope?: "read" | "write"
  days: number
  draftFolderId?: string
}): Promise<
  Result<{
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
    return failure(error)
  }
}

export async function revokeTokenAction(tokenId: string): Promise<Result> {
  try {
    const actor = await pageActor()
    revokeApiToken(actor, tokenId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}
