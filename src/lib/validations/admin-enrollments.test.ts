import { describe, expect, it } from "vitest";

import {
  adminEnrollmentCreateSchema,
  adminEnrollmentsQueryToParams,
  isValidAdminEnrollmentStatus,
  parseAdminEnrollmentsQuery,
  paymentInputSchema,
} from "@/lib/validations/admin-enrollments";

describe("parseAdminEnrollmentsQuery", () => {
  it("defaults to newest sort on page 1 with no filters", () => {
    const query = parseAdminEnrollmentsQuery({});
    expect(query).toEqual({ sort: "newest", page: 1 });
  });

  it("parses search, both filters, sort, and page at once", () => {
    const query = parseAdminEnrollmentsQuery({
      q: "  ui-ux ",
      status: "ACTIVE",
      payment: "REFUNDED",
      sort: "course",
      page: "3",
    });
    expect(query).toEqual({
      q: "ui-ux",
      status: "ACTIVE",
      payment: "REFUNDED",
      sort: "course",
      page: 3,
    });
  });

  it("drops invalid values individually without losing valid filters", () => {
    const query = parseAdminEnrollmentsQuery({
      q: "student",
      status: "PENDING",
      payment: "FREE",
      sort: "revenue",
      page: "0",
    });
    expect(query).toEqual({ q: "student", sort: "newest", page: 1 });
  });

  it("ignores unknown keys and takes the first value of repeated params", () => {
    const query = parseAdminEnrollmentsQuery({
      evil: "1",
      payment: ["PAID", "NONE"],
    });
    expect(query).toEqual({ payment: "PAID", sort: "newest", page: 1 });
  });
});

describe("adminEnrollmentsQueryToParams", () => {
  it("emits only set filters and the non-default sort/page", () => {
    const params = adminEnrollmentsQueryToParams({
      q: "ada",
      payment: "NONE",
      sort: "oldest",
      page: 2,
    });
    expect(params.toString()).toBe("q=ada&payment=NONE&sort=oldest&page=2");
  });

  it("emits nothing for the default query", () => {
    const params = adminEnrollmentsQueryToParams({ sort: "newest", page: 1 });
    expect(params.toString()).toBe("");
  });
});

describe("paymentInputSchema", () => {
  it("accepts a full offline payment and returns numbers and dates", () => {
    const parsed = paymentInputSchema.parse({
      amount: "49.50",
      method: "BANK_TRANSFER",
      reference: "TRX-2026-001",
      note: "Collected in person",
      paidAt: "2026-12-28",
    });
    expect(parsed.amount).toBe(49.5);
    expect(parsed.method).toBe("BANK_TRANSFER");
    expect(parsed.reference).toBe("TRX-2026-001");
    expect(parsed.paidAt).toEqual(new Date("2026-12-28T00:00:00.000Z"));
  });

  it("treats empty reference and note as null and defaults nothing else", () => {
    const parsed = paymentInputSchema.parse({
      amount: "49",
      method: "CASH",
      reference: "",
      note: undefined,
      paidAt: "2026-12-28",
    });
    expect(parsed.reference).toBeNull();
    expect(parsed.note).toBeNull();
  });

  it("rejects malformed amounts", () => {
    for (const amount of ["abc", "-5", "0", "0.001", "1,49", "12345678", "49.999", ""]) {
      expect(
        paymentInputSchema.safeParse({
          amount,
          method: "CASH",
          paidAt: "2026-12-28",
        }).success,
      ).toBe(false);
    }
  });

  it("accepts amounts up to the 7-digit ceiling with 2 decimals", () => {
    const parsed = paymentInputSchema.parse({
      amount: "9999999.99",
      method: "CARD",
      paidAt: "2026-12-28",
    });
    expect(parsed.amount).toBe(9999999.99);
  });

  it("rejects non-ISO or impossible dates", () => {
    for (const paidAt of ["28/12/2026", "2026-13-01", "2026-02-31", "not-a-date", "1999-12-31"]) {
      expect(
        paymentInputSchema.safeParse({
          amount: "49",
          method: "CASH",
          paidAt,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects unknown payment methods", () => {
    const result = paymentInputSchema.safeParse({
      amount: "49",
      method: "PAYPAL",
      paidAt: "2026-12-28",
    });
    expect(result.success).toBe(false);
  });
});

describe("adminEnrollmentCreateSchema", () => {
  it("requires user and course ids", () => {
    expect(adminEnrollmentCreateSchema.safeParse({}).success).toBe(false);
  });

  it("accepts a grant without payment (free course or admin gift)", () => {
    const parsed = adminEnrollmentCreateSchema.parse({
      userId: "usr_1",
      courseId: "crs_1",
    });
    expect(parsed.payment).toBeUndefined();
  });

  it("accepts a grant with the offline payment attached", () => {
    const parsed = adminEnrollmentCreateSchema.parse({
      userId: "usr_1",
      courseId: "crs_1",
      payment: { amount: "59", method: "CARD", reference: "", note: "", paidAt: "2026-12-28" },
    });
    expect(parsed.payment?.amount).toBe(59);
    expect(parsed.payment?.reference).toBeNull();
  });

  it("rejects an invalid embedded payment instead of dropping it silently", () => {
    const result = adminEnrollmentCreateSchema.safeParse({
      userId: "usr_1",
      courseId: "crs_1",
      payment: { amount: "nope", method: "CARD", paidAt: "2026-12-28" },
    });
    expect(result.success).toBe(false);
  });
});

describe("isValidAdminEnrollmentStatus", () => {
  it("accepts the two enrollment statuses only", () => {
    expect(isValidAdminEnrollmentStatus("ACTIVE")).toBe(true);
    expect(isValidAdminEnrollmentStatus("COMPLETED")).toBe(true);
    expect(isValidAdminEnrollmentStatus("ARCHIVED")).toBe(false);
    expect(isValidAdminEnrollmentStatus(42)).toBe(false);
  });
});
