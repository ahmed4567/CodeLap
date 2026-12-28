"use server";

import { headers } from "next/headers";
import { updateTag } from "next/cache";

import { db } from "@/lib/db";
import { announcementRecipientIds, safeBroadcastNotification } from "@/lib/notifications";
import { findAdminCategoryTarget } from "@/lib/admin-categories";
import { findAdminCourseTarget, countCourseEnrollments } from "@/lib/admin-courses";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { isRole, roleAtLeast } from "@/lib/rbac";
import { canTransitionCourseStatus, isCourseStatus } from "@/lib/admin-course-policy";
import { adminCourseCreateSchema, adminCourseUpdateSchema } from "@/lib/validations/admin-courses";

export type AdminCourseActionError =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "invalid_input"
  | "invalid_transition"
  | "category_not_found"
  | "duplicate"
  | "course_in_use"
  | "rate_limited";

export type AdminCourseMutationResult = { ok: true } | { ok: false; error: AdminCourseActionError };
export type AdminCourseCreateResult =
  { ok: true; courseId: string } | { ok: false; error: AdminCourseActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

/**
 * Shared auth gate for every admin course mutation (P6-03). ADMIN-only,
 * enforced on the server regardless of what the UI allowed: guests and
 * suspended users are rejected, and every role below ADMIN is forbidden.
 */
async function requireAdmin(): Promise<
  { ok: false; error: AdminCourseActionError } | { ok: true; actingUserId: string }
> {
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminCatalog",
    `user:${acting.id}:${await clientIdentifier()}`,
  );
  if (!limit.success) {
    return { ok: false, error: "rate_limited" };
  }

  return { ok: true, actingUserId: acting.id };
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2002";
}

/** Maps validated form input to Prisma columns; prices land as FREE=null. */
function courseWriteData(course: {
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  objectives: string[];
  prerequisites: string[];
  categoryId: string;
  instructorName: string;
  instructorBio: string | null;
  level: string;
  estimatedMinutes: number;
  language: string;
  pricingModel: string;
  price: number | null;
}) {
  return {
    title: course.title,
    slug: course.slug,
    shortDescription: course.shortDescription,
    description: course.description,
    objectives: course.objectives,
    prerequisites: course.prerequisites,
    category: { connect: { id: course.categoryId } },
    instructorName: course.instructorName,
    instructorBio: course.instructorBio,
    level: course.level as never,
    estimatedMinutes: course.estimatedMinutes,
    language: course.language,
    pricingModel: course.pricingModel as never,
    price: course.pricingModel === "PREMIUM" ? course.price : null,
    currency: course.pricingModel === "PREMIUM" ? "USD" : null,
  };
}

/**
 * Creates a course (P6-03, spec §14.3). New courses always start DRAFT —
 * publishing is a separate, audited decision. Guards: ADMIN only, inputs
 * validated server-side (money included), category existence checked, and
 * the slug unique constraint is the source of truth for races.
 */
export async function adminCreateCourseAction(input: unknown): Promise<AdminCourseCreateResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const parsed = adminCourseCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const course = parsed.data;

  const category = await findAdminCategoryTarget(course.categoryId);
  if (!category) return { ok: false, error: "category_not_found" };

  try {
    const created = await db.course.create({
      data: { ...courseWriteData(course), status: "DRAFT" },
      select: { id: true },
    });

    updateTag("courses");
    logger.info("Admin created course", {
      actingUserId: gate.actingUserId,
      courseId: created.id,
      slug: course.slug,
      categoryId: course.categoryId,
    });
    return { ok: true, courseId: created.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "duplicate" };
    }
    throw error;
  }
}

/**
 * Updates a course (P6-03): every field from the form. Slug edits are
 * allowed (public routes re-resolve by slug) but must stay unique; price
 * changes refresh the public catalog cache immediately.
 */
export async function adminUpdateCourseAction(
  courseId: unknown,
  input: unknown,
): Promise<AdminCourseMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const parsed = adminCourseUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const course = parsed.data;

  const target = await findAdminCourseTarget(courseId);
  if (!target) return { ok: false, error: "not_found" };

  const category = await findAdminCategoryTarget(course.categoryId);
  if (!category) return { ok: false, error: "category_not_found" };

  try {
    await db.course.update({
      where: { id: target.id },
      data: courseWriteData(course),
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "duplicate" };
    }
    throw error;
  }

  updateTag("courses");
  logger.info("Admin updated course", {
    actingUserId: gate.actingUserId,
    courseId: target.id,
    slug: course.slug,
  });
  return { ok: true };
}

/**
 * Sets a course publication status (P6-03): publish, unpublish (back to
 * DRAFT), or archive. The transition policy is enforced server-side
 * (`canTransitionCourseStatus`) — and publication status is exactly what
 * controls catalog visibility, so the public cache is refreshed on every
 * change.
 */
export async function adminSetCourseStatusAction(
  courseId: unknown,
  status: unknown,
): Promise<AdminCourseMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }
  if (!isCourseStatus(status)) return { ok: false, error: "invalid_input" };

  const target = await findAdminCourseTarget(courseId);
  if (!target) return { ok: false, error: "not_found" };

  const from = target.status as never;
  if (!canTransitionCourseStatus(from, status)) {
    logger.warn("Rejected invalid course status transition", {
      actingUserId: gate.actingUserId,
      courseId: target.id,
      from: target.status,
      to: status,
    });
    return { ok: false, error: "invalid_transition" };
  }

  await db.course.update({
    where: { id: target.id },
    data: { status: status as never },
  });

  updateTag("courses");
  logger.info("Admin changed course status", {
    actingUserId: gate.actingUserId,
    courseId: target.id,
    from: target.status,
    to: status,
  });

  // APP_SPEC §13 "new course announcements": publishing broadcasts an
  // in-app notification to every user who has announcements enabled.
  // Fire and forget — the publication write above is the source of truth.
  if (status === "PUBLISHED") {
    const recipients = await announcementRecipientIds();
    await safeBroadcastNotification({
      userIds: recipients,
      type: "NEW_COURSE_PUBLISHED",
      params: { courseTitle: target.title, courseSlug: target.slug },
    });
  }

  return { ok: true };
}

/**
 * Deletes a course (P6-03). Integrity rule: a course with enrollments
 * cannot be deleted — the cascade would erase learners' access, progress,
 * certificates, and the offline-payment ledger (the revenue audit trail).
 * The operator archives instead; deletion is for draft mistakes. The check
 * runs server-side on the live count, never trusting the client.
 */
export async function adminDeleteCourseAction(
  courseId: unknown,
): Promise<AdminCourseMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const target = await findAdminCourseTarget(courseId);
  if (!target) return { ok: false, error: "not_found" };

  const assigned = await countCourseEnrollments(target.id);
  if (assigned > 0) {
    logger.warn("Rejected course deletion with enrollments", {
      actingUserId: gate.actingUserId,
      courseId: target.id,
      assigned,
    });
    return { ok: false, error: "course_in_use" };
  }

  await db.course.delete({ where: { id: target.id } });

  updateTag("courses");
  logger.info("Admin deleted course", {
    actingUserId: gate.actingUserId,
    courseId: target.id,
    slug: target.slug,
  });
  return { ok: true };
}
