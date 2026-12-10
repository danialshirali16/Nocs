"use server"

import { revalidatePath } from "next/cache"

import { actionFailure, type ActionResult } from "@/app/actions/shared"
import type { ItemPresentation, ItemPresentationInput } from "@/lib/presentation"
import { pageActor } from "@/server/auth/current"
import {
  markAgentInboxSeen,
  setPinState,
  updateItemPresentation,
} from "@/server/documents/service"

export async function togglePinAction(input: {
  itemId: string
  pinned: boolean
}): Promise<ActionResult<{ pinned: boolean }>> {
  try {
    const actor = await pageActor()
    const result = setPinState(actor, input.itemId, input.pinned)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return actionFailure("[nocs:ux-action]", error)
  }
}

export async function updatePresentationAction(
  input: { itemId: string } & ItemPresentationInput
): Promise<ActionResult<{ presentation: ItemPresentation | null }>> {
  try {
    const actor = await pageActor()
    const presentation = updateItemPresentation(actor, input.itemId, {
      coverPreset: input.coverPreset ?? null,
      iconKind: input.iconKind ?? null,
      iconValue: input.iconValue ?? null,
      iconColor: input.iconColor ?? null,
    })
    revalidatePath("/", "layout")
    return { ok: true, presentation }
  } catch (error) {
    return actionFailure("[nocs:ux-action]", error)
  }
}

export async function markAgentInboxSeenAction(input: {
  workspaceId: string
}): Promise<ActionResult<{ lastSeenAt: string }>> {
  try {
    const actor = await pageActor()
    const result = markAgentInboxSeen(actor, input.workspaceId)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return actionFailure("[nocs:ux-action]", error)
  }
}
