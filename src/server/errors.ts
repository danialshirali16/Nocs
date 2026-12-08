export class AppError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: Record<string, unknown>

  constructor(
    code: string,
    message: string,
    status: number,
    details?: Record<string, unknown>
  ) {
    super(message)
    this.name = "AppError"
    this.code = code
    this.status = status
    this.details = details
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super("not_found", message, 404)
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Permission denied") {
    super("forbidden", message, 403)
  }
}

export class ConflictError extends AppError {
  constructor(currentRevision: string, message = "The document changed since it was read") {
    super("conflict", message, 409, { currentRevision })
  }
}

export class InvalidInputError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("invalid_input", message, 400, details)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super("unauthorized", message, 401)
  }
}

export class ScopeRequiredError extends AppError {
  constructor(requiredScope: string) {
    super("scope_required", `This token needs the ${requiredScope} scope`, 403, {
      requiredScope,
    })
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}

export function publicError(error: unknown): {
  code: string
  message: string
  status: number
  details?: Record<string, unknown>
} {
  if (isAppError(error)) {
    return { code: error.code, message: error.message, status: error.status, details: error.details }
  }
  return { code: "internal_error", message: "Something went wrong", status: 500 }
}
