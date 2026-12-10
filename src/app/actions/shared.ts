import { isAppError } from "@/server/errors"

export type ActionError = { code: string; message: string; [key: string]: unknown }

export type ActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: ActionError }

export function actionFailure(
  logTag: string,
  error: unknown
): { ok: false; error: ActionError } {
  if (isAppError(error)) {
    return {
      ok: false,
      error: { code: error.code, message: error.message, ...(error.details ?? {}) },
    }
  }
  console.error(logTag, error)
  return { ok: false, error: { code: "internal_error", message: "Something went wrong" } }
}
