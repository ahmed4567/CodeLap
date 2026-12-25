export type ErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: { details?: Record<string, unknown> },
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.details = options?.details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function badRequest(
  message = "Bad request",
  details?: Record<string, unknown>,
) {
  return new AppError("BAD_REQUEST", message, { details });
}

export function unauthorized(message = "Authentication required") {
  return new AppError("UNAUTHORIZED", message);
}

export function forbidden(message = "Insufficient permissions") {
  return new AppError("FORBIDDEN", message);
}

export function notFound(message = "Resource not found") {
  return new AppError("NOT_FOUND", message);
}

export function conflict(message = "Resource conflict") {
  return new AppError("CONFLICT", message);
}

export function rateLimited(message = "Too many requests") {
  return new AppError("RATE_LIMITED", message);
}

export function internal(message = "Internal server error") {
  return new AppError("INTERNAL", message);
}
