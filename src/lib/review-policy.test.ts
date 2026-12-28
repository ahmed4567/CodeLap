import { describe, expect, it } from "vitest";

import {
  REVIEW_COMMENT_MAX,
  REVIEW_MAX_RATING,
  REVIEW_MIN_RATING,
  canModerateTo,
  canVoteHelpful,
  isReviewStatus,
  reviewAggregate,
} from "@/lib/review-policy";

describe("isReviewStatus", () => {
  it("accepts the three moderation states", () => {
    expect(isReviewStatus("PENDING")).toBe(true);
    expect(isReviewStatus("APPROVED")).toBe(true);
    expect(isReviewStatus("REJECTED")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isReviewStatus("approved")).toBe(false);
    expect(isReviewStatus("DELETED")).toBe(false);
    expect(isReviewStatus(null)).toBe(false);
    expect(isReviewStatus(1)).toBe(false);
  });
});

describe("canModerateTo (moderation transition policy)", () => {
  it("approve is meaningful from PENDING and REJECTED", () => {
    expect(canModerateTo("PENDING", "APPROVED")).toBe(true);
    expect(canModerateTo("REJECTED", "APPROVED")).toBe(true);
    expect(canModerateTo("APPROVED", "APPROVED")).toBe(false);
  });

  it("reject is meaningful from PENDING and APPROVED", () => {
    expect(canModerateTo("PENDING", "REJECTED")).toBe(true);
    expect(canModerateTo("APPROVED", "REJECTED")).toBe(true);
    expect(canModerateTo("REJECTED", "REJECTED")).toBe(false);
  });
});

describe("reviewAggregate (approved ratings only)", () => {
  it("returns zero average and count for no approved ratings", () => {
    expect(reviewAggregate([])).toEqual({ average: 0, count: 0 });
  });

  it("averages the approved ratings", () => {
    expect(reviewAggregate([5])).toEqual({ average: 5, count: 1 });
    expect(reviewAggregate([4, 5])).toEqual({ average: 4.5, count: 2 });
    expect(reviewAggregate([1, 2, 3, 4])).toEqual({ average: 2.5, count: 4 });
  });

  it("rounds to two decimals to keep the stored Float stable", () => {
    // 14 / 3 = 4.6666…
    expect(reviewAggregate([5, 5, 4])).toEqual({ average: 4.67, count: 3 });
    // 11 / 3 = 3.6666…
    expect(reviewAggregate([4, 4, 3])).toEqual({ average: 3.67, count: 3 });
  });

  it("ignores nothing — the caller passes only approved ratings", () => {
    // The recompute query filters by status; the math stays pure.
    expect(reviewAggregate([3])).toEqual({ average: 3, count: 1 });
  });
});

describe("canVoteHelpful", () => {
  const voter = "user-2";

  it("allows a non-author to vote on an approved review", () => {
    expect(canVoteHelpful({ userId: "user-1", status: "APPROVED" }, voter)).toBe(true);
  });

  it("forbids voting for your own review", () => {
    expect(canVoteHelpful({ userId: voter, status: "APPROVED" }, voter)).toBe(false);
  });

  it("forbids voting on reviews that are not public", () => {
    expect(canVoteHelpful({ userId: "user-1", status: "PENDING" }, voter)).toBe(false);
    expect(canVoteHelpful({ userId: "user-1", status: "REJECTED" }, voter)).toBe(false);
  });
});

describe("rating + comment bounds", () => {
  it("keeps the five-star scale closed at both ends", () => {
    expect(REVIEW_MIN_RATING).toBe(1);
    expect(REVIEW_MAX_RATING).toBe(5);
    expect(REVIEW_COMMENT_MAX).toBeGreaterThan(0);
  });
});
