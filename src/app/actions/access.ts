"use server"

import { revalidatePath } from "next/cache"

import { pageActor } from "@/server/auth/current"
import { addAclRule, removeAclRule, setInheritance, type AclRuleInput } from "@/server/acl/manage"
import { isAppError } from "@/server/errors"

type Result = { ok: true } | { ok: false; error: { code: string; message: string } }

function failure(error: unknown): Result {
  if (isAppError(error)) return { ok: false, error: { code: error.code, message: error.message } }
  console.error("[folio:acl]", error)
  return { ok: false, error: { code: "internal_error", message: "Something went wrong" } }
}

export async function addAclRuleAction(
  itemId: string,
  input: AclRuleInput
): Promise<Result> {
  try {
    const actor = await pageActor()
    addAclRule(actor, itemId, input)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function removeAclRuleAction(entryId: string): Promise<Result> {
  try {
    const actor = await pageActor()
    removeAclRule(actor, entryId)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export async function setInheritanceAction(itemId: string, inherit: boolean): Promise<Result> {
  try {
    const actor = await pageActor()
    setInheritance(actor, itemId, inherit)
    revalidatePath("/", "layout")
    return { ok: true }
  } catch (error) {
    return failure(error)
  }
}

export type { AclRuleInput }
