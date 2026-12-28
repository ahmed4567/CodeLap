import { describe, expect, it } from "vitest";

import { paymentListState, refundViolation } from "@/lib/admin-enrollment-policy";

describe("refundViolation", () => {
  it("flags a missing payment as nothing to refund", () => {
    expect(refundViolation(null)).toBe("no_payment");
    expect(refundViolation(undefined)).toBe("no_payment");
  });

  it("flags an already refunded payment", () => {
    expect(refundViolation({ status: "REFUNDED" })).toBe("already_refunded");
  });

  it("allows refunding a paid payment", () => {
    expect(refundViolation({ status: "PAID" })).toBeNull();
  });
});

describe("paymentListState", () => {
  it("maps absence, paid, and refunded to list badges", () => {
    expect(paymentListState(null)).toBe("NONE");
    expect(paymentListState(undefined)).toBe("NONE");
    expect(paymentListState({ status: "PAID" })).toBe("PAID");
    expect(paymentListState({ status: "REFUNDED" })).toBe("REFUNDED");
  });
});
