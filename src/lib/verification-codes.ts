import { randomInt } from "node:crypto";

/**
 * Public certificate verification codes (P4-04). Pure module so the format
 * is unit-testable without a database.
 */

/** Verification-alphabet without ambiguous glyphs (no 0/O/1/I/L/U). */
const VERIFICATION_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const VERIFICATION_LENGTH = 12;
const VERIFICATION_PREFIX = "CL";

/**
 * Public verification code, e.g. `CL-7QJ9M2XK4RBT`. Uniqueness is enforced
 * by the unique index on certificates.verificationId, with a retry loop in
 * the issuer for the rare collision.
 */
export function generateVerificationId(): string {
  let code = "";
  for (let i = 0; i < VERIFICATION_LENGTH; i += 1) {
    code += VERIFICATION_ALPHABET[randomInt(VERIFICATION_ALPHABET.length)];
  }
  return `${VERIFICATION_PREFIX}-${code}`;
}
