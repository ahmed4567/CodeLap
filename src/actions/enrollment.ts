"use server";

import { headers } from "next/headers";

import { db } from "@/lib/db";
import { safeCreateNotification } from "@/lib/notifications";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";

export type EnrollResult =
  | { ok: true; status: "enrolled" | "already_enrolled" }
  | { ok: false; error: "unauthenticated" | "not_found" | "not_enrollable" | "rate_limited" };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2002";
}

/**
 * Enrolls the signed-in student in a course (P2-05).
 *
 * Server-side only: every rule is enforced here, never on the client.
 *  - Unauthenticated and suspended users are rejected (401 semantics).
 *  - Only PUBLISHED courses can be enrolled in.
 *  - Only FREE courses in Phase 2; premium/subscription purchase flows
 *    arrive with Phase 5, so their courses are rejected here for now.
 *  - One enrollment per student per course: the unique(userId, courseId)
 *    constraint is the source of truth; a re-run reports already_enrolled.
 */
export async function enrollAction(courseId: unknown): Promise<EnrollResult> {
  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  // Authenticated, ACTIVE users only — guests get a distinct error so the
  // client can bounce them to the sign-in page.
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("enroll", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, status: true, pricingModel: true, title: true, slug: true },
  });
  if (!course || course.status !== "PUBLISHED") {
    return { ok: false, error: "not_found" };
  }
  if (course.pricingModel !== "FREE") {
    // Premium/subscription enrollment opens with Phase 5 payments.
    return { ok: false, error: "not_enrollable" };
  }

  try {
    await db.enrollment.create({
      data: { userId: user.id, courseId: course.id },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: true, status: "already_enrolled" };
    }
    throw error;
  }

  logger.info("Enrollment created", { userId: user.id, courseId: course.id });

  // APP_SPEC §13: enrollment confirmation notification (P6-05). Fire and
  // forget — the enrollment row above is the source of truth.
  await safeCreateNotification({
    userId: user.id,
    type: "ENROLLMENT_CONFIRMED",
    params: { courseTitle: course.title, courseSlug: course.slug },
  });

  return { ok: true, status: "enrolled" };
}
