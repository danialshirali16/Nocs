"use server"

import { revalidatePath } from "next/cache"

import { pageActor } from "@/server/auth/current"
import { isAppError } from "@/server/errors"
import {
  declineProposal,
  publishProposal,
  requestChangesOnProposal,
  type PublishProposalResult,
} from "@/server/proposals/service"

type ActionResult<T> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: string; message: string; [key: string]: unknown } }

function failure(error: unknown): {
  ok: false
  error: { code: string; message: string; [key: string]: unknown }
} {
  if (isAppError(error)) {
    return {
      ok: false,
      error: { code: error.code, message: error.message, ...(error.details ?? {}) },
    }
  }
  console.error("[nocs:proposal]", error)
  return { ok: false, error: { code: "internal_error", message: "Something went wrong" } }
}

export async function publishProposalAction(input: {
  proposalId: string
  decisionNote?: string
  acknowledgeVerification?: boolean
}): Promise<ActionResult<PublishProposalResult>> {
  try {
    const actor = await pageActor()
    const result = await publishProposal(actor, input.proposalId, {
      decisionNote: input.decisionNote,
      acknowledgeVerification: input.acknowledgeVerification,
    })
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function declineProposalAction(input: {
  proposalId: string
  decisionNote?: string
}): Promise<ActionResult<{ proposalId: string; status: "declined" }>> {
  try {
    const actor = await pageActor()
    const result = declineProposal(actor, input.proposalId, input.decisionNote)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function requestChangesProposalAction(input: {
  proposalId: string
  decisionNote: string
}): Promise<ActionResult<{ proposalId: string; status: "changes_requested" }>> {
  try {
    const actor = await pageActor()
    const result = requestChangesOnProposal(actor, input.proposalId, input.decisionNote)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}
