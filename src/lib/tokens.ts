import { createHash, randomBytes } from "node:crypto";

/**
 * Generates a URL-safe opaque token (64 hex chars) for flows such as
 * password reset. The raw value is delivered to the user; only its hash
 * is persisted.
 */
export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Hashes a token before storage so a database leak cannot be replayed
 * against the reset endpoint.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
