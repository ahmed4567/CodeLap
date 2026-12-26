import { describe, expect, it } from "vitest";

import { annualSavingsPercent } from "@/lib/pricing";
import { demoPlans, DEMO_PLAN_SLUGS } from "@/lib/demo-plans";

describe("demo subscription plans", () => {
  it("has unique slugs", () => {
    expect(new Set(DEMO_PLAN_SLUGS).size).toBe(DEMO_PLAN_SLUGS.length);
  });

  it("offers exactly one monthly and one annual interval", () => {
    const intervals = demoPlans.map((plan) => plan.interval).sort();
    expect(intervals).toEqual(["ANNUAL", "MONTHLY"]);
  });

  it("has positive prices and matching currencies", () => {
    const currencies = new Set(demoPlans.map((plan) => plan.currency));
    expect(currencies.size).toBe(1);
    for (const plan of demoPlans) {
      expect(plan.price).toBeGreaterThan(0);
    }
  });

  it("prices the annual plan below 12 monthly payments", () => {
    const monthly = demoPlans.find((plan) => plan.interval === "MONTHLY");
    const annual = demoPlans.find((plan) => plan.interval === "ANNUAL");
    expect(monthly).toBeDefined();
    expect(annual).toBeDefined();
    if (!monthly || !annual) return;
    expect(annual.price).toBeLessThan(monthly.price * 12);
    // The rendered "Save X%" badge must therefore be a positive value.
    expect(annualSavingsPercent(monthly.price, annual.price)).toBeGreaterThan(0);
  });

  it("has contiguous unique orderIndex starting at 1", () => {
    const orders = demoPlans.map((plan) => plan.orderIndex);
    expect(orders).toEqual(demoPlans.map((_, index) => index + 1));
  });

  it("ships at least one feature bullet per plan", () => {
    for (const plan of demoPlans) {
      expect(plan.features.length).toBeGreaterThan(0);
      expect(plan.features.every((feature) => feature.trim().length > 0)).toBe(true);
    }
  });

  it("seeds only active plans", () => {
    for (const plan of demoPlans) {
      expect(plan.isActive).toBe(true);
    }
  });
});
