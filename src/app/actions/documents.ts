"use server"

import { revalidatePath } from "next/cache"

import { pageActor } from "@/server/auth/current"
import {
  createDocument,
  createFolder,
  readDocument,
  restoreDocument,
  updateDocument,
  type DocumentWriteResult,
} from "@/server/documents/service"
import type { EditEvidenceInput } from "@/server/evidence/service"
import { isAppError } from "@/server/errors"

type ActionResult<T> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: string; message: string; [key: string]: unknown } }

function failure(error: unknown): { ok: false; error: { code: string; message: string; [key: string]: unknown } } {
  if (isAppError(error)) {
    return {
      ok: false,
      error: { code: error.code, message: error.message, ...(error.details ?? {}) },
    }
  }
  console.error("[nocs:action]", error)
  return { ok: false, error: { code: "internal_error", message: "Something went wrong" } }
}

export async function createDocumentAction(input: {
  folderId: string
  filename: string
  markdown: string
  idempotencyKey?: string
}): Promise<ActionResult<{ documentId: string; revision: string; title: string }>> {
  try {
    const actor = await pageActor()
    const result = await createDocument(actor, input)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function createFolderAction(input: {
  parentId: string
  name: string
}): Promise<ActionResult<{ id: string; path: string }>> {
  try {
    const actor = await pageActor()
    const folder = await createFolder(actor, input.parentId, input.name)
    revalidatePath("/", "layout")
    return { ok: true, id: folder.id, path: folder.path }
  } catch (error) {
    return failure(error)
  }
}

export async function saveDocumentAction(input: {
  documentId: string
  baseRevision: string
  markdown: string
  title?: string
  propose?: boolean
  idempotencyKey?: string
  evidence?: EditEvidenceInput
}): Promise<ActionResult<DocumentWriteResult>> {
  try {
    const actor = await pageActor()
    const result = await updateDocument(actor, input)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function restoreVersionAction(input: {
  documentId: string
  targetRevision: string
  baseRevision: string
  idempotencyKey?: string
  reason?: string
}): Promise<ActionResult<DocumentWriteResult>> {
  try {
    const actor = await pageActor()
    const result = await restoreDocument(actor, input)
    revalidatePath("/", "layout")
    return { ok: true, ...result }
  } catch (error) {
    return failure(error)
  }
}

export async function loadDocumentForEditAction(documentId: string): Promise<
  ActionResult<{ content: string; revision: string; title: string }>
> {
  try {
    const actor = await pageActor()
    const document = await readDocument(actor, documentId)
    return {
      ok: true,
      content: document.content,
      revision: document.revision ?? "",
      title: document.title,
    }
  } catch (error) {
    return failure(error)
  }
}
