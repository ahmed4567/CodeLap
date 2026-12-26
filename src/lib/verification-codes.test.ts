import { describe, expect, it } from "vitest";

import { generateVerificationId } from "@/lib/verification-codes";

describe("certificate verification codes", () => {
  it("matches the CL-<12 chars> public format", () => {
    expect(generateVerificationId()).toMatch(/^CL-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{12}$/);
  });

  it("avoids ambiguous glyphs in the alphabet", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateVerificationId().slice("CL-".length);
      expect(code).not.toMatch(/[0O1ILU]/);
    }
  });

  it("generates unique codes across a large sample", () => {
    const codes = new Set(Array.from({ length: 1000 }, () => generateVerificationId()));
    expect(codes.size).toBe(1000);
  });
});
