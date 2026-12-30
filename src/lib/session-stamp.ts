import { createHash } from "node:crypto";

/**
 * Session invalidation stamp (P7-02 security review).
 *
 * A short derived marker of the user's current password hash. It is written
 * into the JWT on the first request after sign-in and re-derived from the
 * database on every subsequent request; when the two disagree the password
 * was changed (reset) after the session was issued, and the session is
 * treated as no longer trustworthy — every guard rejects it and the user
 * signs in again with the new password.
 *
 * Properties: it is not reversible (sha-256 of the bcrypt hash, truncated),
 * does not equal the bcrypt hash, and cannot be compared back to the
 * password itself, so storing it inside the signed JWT leaks nothing an
 * attacker could use — it exists purely as a change detector.
 */
export function passwordStamp(passwordHash: string): string {
  return createHash("sha256")
    .update(`codelap:session-stamp:${passwordHash}`)
    .digest("hex")
    .slice(0, 16);
}
