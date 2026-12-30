import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { passwordStamp } from "@/lib/session-stamp";

describe("passwordStamp", () => {
  it("returns a stable 16-hex-char marker for the same input", () => {
    const a = passwordStamp("$2b$12$hash-one");
    const b = passwordStamp("$2b$12$hash-one");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
  });

  it("changes when the underlying password hash changes", () => {
    const before = passwordStamp("$2b$12$hash-one");
    const after = passwordStamp("$2b$12$hash-two");
    expect(after).not.toBe(before);
  });

  it("is not the bcrypt hash itself and does not contain it", () => {
    const hash = "$2b$12$TJe4EcyfG6xpO/M9Wld9M.LBCeERBdLtoTD4uf3/v3pikqT6xk3rK";
    const stamp = passwordStamp(hash);
    expect(stamp).not.toContain(hash);
    expect(stamp).toHaveLength(16);
  });

  it("is domain-separated: different from a plain sha-256 of the hash", () => {
    // If the stamp were just sha256(hash), a leaked stamp could be replayed
    // against a naive consumer; the domain separator prevents that.
    const plain = createHash("sha256").update("$2b$12$x").digest("hex").slice(0, 16);
    expect(passwordStamp("$2b$12$x")).not.toBe(plain);
  });
});
