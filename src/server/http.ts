import { config } from "@/server/config"
import { AppError, publicError } from "@/server/errors"

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin")
  if (origin && !config.allowedOrigins.has(origin)) {
    throw new AppError("forbidden_origin", "Origin is not allowed", 403)
  }
}

export function noStore(headers?: HeadersInit): Headers {
  const result = new Headers(headers)
  result.set("cache-control", "private, no-store")
  result.set("vary", "Cookie, Authorization")
  return result
}

export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: noStore() })
}

export function errorResponse(error: unknown): Response {
  const payload = publicError(error)
  return jsonResponse(
    { error: { code: payload.code, message: payload.message, ...(payload.details ?? {}) } },
    payload.status
  )
}
