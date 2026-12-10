"use server"

import { revalidatePath } from "next/cache"

import { actionFailure, type ActionResult } from "@/app/actions/shared"
import { pageActor } from "@/server/auth/current"
import {
  declineProposal,
  publishProposal,
  requestChangesOnProposal,
  type PublishProposalResult,
} from "@/server/proposals/service"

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
    return actionFailure("[nocs:proposal]", error)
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
    return actionFailure("[nocs:proposal]", error)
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
    return actionFailure("[nocs:proposal]", error)
  }
}
