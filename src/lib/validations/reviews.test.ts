import { describe, expect, it } from "vitest";

import {
  ADMIN_REVIEW_SORTS,
  adminReviewsQueryToParams,
  parseAdminReviewsQuery,
  reviewInputSchema,
} from "@/lib/validations/reviews";

describe("reviewInputSchema", () => {
  it("accepts a five-star rating with a trimmed comment", () => {
    expect(reviewInputSchema.parse({ rating: "5", comment: "  Great course  " })).toEqual({
      rating: 5,
      comment: "Great course",
    });
  });

  it("rejects ratings outside 1..5 and non-integer stars", () => {
    expect(reviewInputSchema.safeParse({ rating: 0, comment: "x" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ rating: 6, comment: "x" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ rating: 4.5, comment: "x" }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ rating: "4", comment: "x" }).success).toBe(true);
  });

  it("rejects empty and over-long comments", () => {
    expect(reviewInputSchema.safeParse({ rating: 4, comment: "   " }).success).toBe(false);
    expect(reviewInputSchema.safeParse({ rating: 4, comment: "a".repeat(2001) }).success).toBe(
      false,
    );
    expect(reviewInputSchema.safeParse({ rating: 4, comment: "a".repeat(2000) }).success).toBe(
      true,
    );
  });
});

describe("parseAdminReviewsQuery", () => {
  it("applies defaults for an empty query", () => {
    expect(parseAdminReviewsQuery({})).toEqual({ sort: "newest", page: 1 });
  });

  it("keeps valid filters and drops invalid ones individually", () => {
    expect(parseAdminReviewsQuery({ status: "PENDING", sort: "rating", page: "3" })).toEqual({
      status: "PENDING",
      sort: "rating",
      page: 3,
    });
    expect(parseAdminReviewsQuery({ status: "DELETED", sort: "best", page: "0" })).toEqual({
      sort: "newest",
      page: 1,
    });
  });

  it("uses the first value when a param repeats", () => {
    expect(parseAdminReviewsQuery({ status: ["PENDING", "APPROVED"] })).toEqual({
      status: "PENDING",
      sort: "newest",
      page: 1,
    });
  });
});

describe("adminReviewsQueryToParams", () => {
  it("omits defaults so URLs stay clean", () => {
    expect(adminReviewsQueryToParams({ sort: "newest", page: 1 }).toString()).toBe("");
  });

  it("keeps every set filter", () => {
    const params = adminReviewsQueryToParams({
      q: "web",
      status: "PENDING",
      sort: "rating",
      page: 2,
    });
    expect(params.toString()).toBe("q=web&status=PENDING&sort=rating&page=2");
  });

  it("lists the supported sorts", () => {
    expect(ADMIN_REVIEW_SORTS).toContain("rating");
  });
});
