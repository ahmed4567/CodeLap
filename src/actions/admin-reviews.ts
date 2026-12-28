"use server";

import { headers } from "next/headers";
import { updateTag } from "next/cache";

import { adminDeleteReview, moderateReview } from "@/lib/reviews";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { isRole, roleAtLeast } from "@/lib/rbac";

/**
 * Admin moderation actions (P6-05, spec §14/§12): approve, reject, delete.
 * ADMIN-only, enforced server-side on every call regardless of what the UI
 * allowed; same-status writes are rejected by the policy; every write
 * recomputes the public rating aggregate and refreshes the catalog cache
 * (the course card shows the rating).
 */

export type AdminReviewActionError =
  "unauthenticated" | "forbidden" | "not_found" | "invalid_input" | "unchanged" | "rate_limited";

export type AdminReviewMutationResult =
  | { ok: true; status: "APPROVED" | "REJECTED" | "DELETED" }
  | { ok: false; error: AdminReviewActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

async function requireAdmin(): Promise<
  | { ok: false; error: "unauthenticated" | "forbidden" | "rate_limited" }
  | { ok: true; actingUserId: string }
> {
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminReviews",
    `user:${acting.id}:${await clientIdentifier()}`,
  );
  if (!limit.success) {
    return { ok: false, error: "rate_limited" };
  }

  return { ok: true, actingUserId: acting.id };
}

export async function adminModerateReviewAction(
  reviewId: unknown,
  decision: unknown,
): Promise<AdminReviewMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof reviewId !== "string" || reviewId.length === 0) {
    return { ok: false, error: "not_found" };
  }
  if (decision !== "APPROVED" && decision !== "REJECTED") {
    return { ok: false, error: "invalid_input" };
  }

  const outcome = await moderateReview(gate.actingUserId, reviewId, decision);
  if (outcome === "not_found" || outcome === "unchanged") return { ok: false, error: outcome };

  // The aggregate feeds the public course rating (cards + details).
  updateTag("courses");
  logger.info("Admin moderated review", { actingUserId: gate.actingUserId, reviewId, decision });
  return { ok: true, status: decision };
}

export async function adminDeleteReviewAction(
  reviewId: unknown,
): Promise<AdminReviewMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof reviewId !== "string" || reviewId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const deleted = await adminDeleteReview(reviewId);
  if (!deleted) return { ok: false, error: "not_found" };

  updateTag("courses");
  return { ok: true, status: "DELETED" };
}
