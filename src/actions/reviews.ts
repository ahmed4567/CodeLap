"use server";

import { headers } from "next/headers";

import { deleteUserReview, submitReview, voteReviewHelpful } from "@/lib/reviews";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { reviewInputSchema } from "@/lib/validations/reviews";

/**
 * Student review actions (P6-05, APP_SPEC §12). Every rule is enforced on the
 * server: auth + ACTIVE, rate limiting, zod validation, then the data-layer
 * eligibility checks (D-05: enrolled students only, one review per course,
 * edits re-moderated).
 */

export type ReviewActionError =
  "unauthenticated" | "not_found" | "invalid_input" | "not_enrolled" | "rate_limited";

export type SubmitReviewResult =
  { ok: true; outcome: "created" | "updated" } | { ok: false; error: ReviewActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

export async function submitReviewAction(
  courseId: unknown,
  rating: unknown,
  comment: unknown,
): Promise<SubmitReviewResult> {
  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("reviewWrite", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const parsed = reviewInputSchema.safeParse({ rating, comment });
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const outcome = await submitReview(user.id, courseId, parsed.data);
  if (outcome === "not_found") return { ok: false, error: "not_found" };
  if (outcome === "not_enrolled") return { ok: false, error: "not_enrolled" };
  return { ok: true, outcome };
}

export type DeleteReviewResult = { ok: true } | { ok: false; error: ReviewActionError };

export async function deleteMyReviewAction(courseId: unknown): Promise<DeleteReviewResult> {
  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("reviewWrite", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const deleted = await deleteUserReview(user.id, courseId);
  if (!deleted) return { ok: false, error: "not_found" };
  return { ok: true };
}

export type VoteResult =
  | { ok: true; voted: "added" | "removed" }
  | { ok: false; error: ReviewActionError | "own_review" | "not_approved" };

export async function voteHelpfulAction(reviewId: unknown): Promise<VoteResult> {
  if (typeof reviewId !== "string" || reviewId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("reviewVote", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const outcome = await voteReviewHelpful(user.id, reviewId);
  if (outcome === "added" || outcome === "removed") {
    return { ok: true, voted: outcome };
  }
  return { ok: false, error: outcome };
}
