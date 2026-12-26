import { describe, expect, it } from "vitest";

import { annualSavingsPercent, effectiveMonthlyPrice } from "@/lib/pricing";

describe("annualSavingsPercent", () => {
  it("computes the rounded percent saved vs 12 monthly payments", () => {
    // 12 × 9.99 = 119.88; 119.88 − 89.99 = 29.89; 29.89 / 119.88 ≈ 24.97% → 25
    expect(annualSavingsPercent(9.99, 89.99)).toBe(25);
  });

  it("returns 0 when the annual price is not cheaper", () => {
    expect(annualSavingsPercent(9.99, 119.88)).toBe(0);
    expect(annualSavingsPercent(9.99, 130)).toBe(0);
  });

  it("returns 0 for a zero or negative monthly price (guard)", () => {
    expect(annualSavingsPercent(0, 89.99)).toBe(0);
    expect(annualSavingsPercent(-5, 10)).toBe(0);
  });
});

describe("effectiveMonthlyPrice", () => {
  it("divides the annual price by 12 and rounds to cents", () => {
    // 89.99 / 12 = 7.4991666… → 7.50 after rounding to 2 decimals
    expect(effectiveMonthlyPrice(89.99)).toBe(7.5);
  });

  it("keeps whole-dollar annual prices exact", () => {
    expect(effectiveMonthlyPrice(120)).toBe(10);
    expect(effectiveMonthlyPrice(24)).toBe(2);
  });
});
