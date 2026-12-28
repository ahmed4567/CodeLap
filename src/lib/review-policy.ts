/**
 * Review policy (P6-05, APP_SPEC §12) — pure, unit-tested rules shared by the
 * server actions and the moderation queue. Review eligibility is decision D-05:
 * only enrolled students may review a course; one review per student per
 * course; editing an approved review resets it to PENDING so an admin
 * re-approves before it is public again (administrators retain final
 * publishing and moderation authority, APP_SPEC §15).
 */

export const REVIEW_MIN_RATING = 1;
export const REVIEW_MAX_RATING = 5;
export const REVIEW_COMMENT_MIN = 1;
export const REVIEW_COMMENT_MAX = 2000;

export const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return (
    typeof value === "string" && (REVIEW_STATUSES as readonly string[]).includes(value)
  );
}

/** Moderation targets; a write that lands on the current status is a no-op. */
export type ModerationDecision = "APPROVED" | "REJECTED";

/**
 * Whether an admin moderation write is meaningful. Approve is valid from
 * PENDING/REJECTED, reject from PENDING/APPROVED — same-status writes are
 * rejected so the audit trail only records real transitions.
 */
export function canModerateTo(status: ReviewStatus, target: ModerationDecision): boolean {
  return status !== target;
}

/**
 * Aggregate over the approved ratings only — PENDING/REJECTED reviews never
 * touch the public average. Average is rounded to 2 decimals to keep the
 * stored Float stable; count 0 forces average 0.
 */
export function reviewAggregate(
  ratings: readonly number[],
): { average: number; count: number } {
  if (ratings.length === 0) return { average: 0, count: 0 };
  const sum = ratings.reduce((total, rating) => total + rating, 0);
  const average = Math.round((sum / ratings.length) * 100) / 100;
  return { average, count: ratings.length };
}

/**
 * Helpful-vote rules (APP_SPEC §12): the author cannot vote for their own
 * review, and only APPROVED (public) reviews can collect votes at all.
 */
export function canVoteHelpful(
  review: { userId: string; status: ReviewStatus },
  voterId: string,
): boolean {
  if (review.userId === voterId) return false;
  return review.status === "APPROVED";
}
