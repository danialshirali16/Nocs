"use server"

import { revalidatePath } from "next/cache"

import { actionFailure, type ActionResult } from "@/app/actions/shared"
import { pageActor } from "@/server/auth/current"
import {
  addAclRule,
  removeAclRule,
  setApprovalPolicy,
  setInheritance,
  type AclRuleInput,
} from "@/server/acl/manage"

export async function addAclRuleAction(
  itemId: string,
  input: AclRuleInput
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    addAclRule(actor, itemId, input)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:acl]", error)
  }
}

export async function removeAclRuleAction(
  entryId: string
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    removeAclRule(actor, entryId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:acl]", error)
  }
}

export async function setInheritanceAction(
  itemId: string,
  inherit: boolean
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    setInheritance(actor, itemId, inherit)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:acl]", error)
  }
}

export async function setApprovalPolicyAction(
  itemId: string,
  requireApproval: boolean
): Promise<ActionResult<Record<string, unknown>>> {
  try {
    const actor = await pageActor()
    setApprovalPolicy(actor, itemId, requireApproval)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return actionFailure("[nocs:acl]", error)
  }
}

export type { AclRuleInput }
