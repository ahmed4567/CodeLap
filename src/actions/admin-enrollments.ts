"use server";

import { headers } from "next/headers";

import { db } from "@/lib/db";
import { findAdminEnrollmentTarget } from "@/lib/admin-enrollments";
import { safeCreateNotification } from "@/lib/notifications";
import { refundViolation } from "@/lib/admin-enrollment-policy";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { isRole, roleAtLeast } from "@/lib/rbac";
import {
  adminEnrollmentCreateSchema,
  isValidAdminEnrollmentStatus,
  paymentInputSchema,
} from "@/lib/validations/admin-enrollments";

export type AdminEnrollmentActionError =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "invalid_input"
  | "duplicate"
  | "no_payment"
  | "already_refunded"
  | "rate_limited";

export type AdminEnrollmentCreateResult =
  { ok: true; enrollmentId: string } | { ok: false; error: AdminEnrollmentActionError };
export type AdminEnrollmentMutationResult =
  { ok: true } | { ok: false; error: AdminEnrollmentActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

/**
 * Shared auth gate for every admin enrollment mutation (P6-06). ADMIN-only,
 * enforced on the server regardless of what the UI allowed: guests and
 * suspended users are rejected, and every role below ADMIN is forbidden.
 */
async function requireAdmin(): Promise<
  { ok: false; error: AdminEnrollmentActionError } | { ok: true; actingUserId: string }
> {
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminEnrollments",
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

/**
 * Grants a user access to a course and records the offline payment that was
 * collected for it (P6-06, decision D-01: payments are collected offline).
 * This is the fulfillment path for paid courses — the public self-enroll
 * action (P2-05) stays FREE-only, so paid access can only ever come from an
 * admin who confirms the money changed hands.
 *
 * Server-side guards: ADMIN only; user and course must exist; one enrollment
 * per user per course (unique constraint is the source of truth — races and
 * retries report `duplicate`); amounts, methods, and dates are validated
 * here, never trusted from the client; the recording admin is stamped on the
 * payment for the audit trail.
 */
export async function adminCreateEnrollmentAction(
  userId: unknown,
  courseId: unknown,
  payment: unknown,
): Promise<AdminEnrollmentCreateResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const parsed = adminEnrollmentCreateSchema.safeParse({ userId, courseId, payment });
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const input = parsed.data;

  const [user, course] = await Promise.all([
    db.user.findUnique({ where: { id: input.userId }, select: { id: true, status: true } }),
    db.course.findUnique({
      where: { id: input.courseId },
      select: { id: true, status: true, currency: true, title: true, slug: true },
    }),
  ]);
  if (!user || !course) return { ok: false, error: "not_found" };

  try {
    const enrollment = await db.enrollment.create({
      data: {
        userId: user.id,
        courseId: course.id,
        // Offline payment recorded in the same transaction as the grant, so
        // access and money can never disagree.
        payment: input.payment
          ? {
              create: {
                amount: input.payment.amount,
                currency: course.currency ?? "USD",
                method: input.payment.method,
                reference: input.payment.reference,
                note: input.payment.note,
                paidAt: input.payment.paidAt,
                recordedById: gate.actingUserId,
              },
            }
          : undefined,
      },
      select: { id: true },
    });

    logger.info("Admin granted enrollment", {
      actingUserId: gate.actingUserId,
      targetUserId: user.id,
      courseId: course.id,
      paymentRecorded: Boolean(input.payment),
    });

    // APP_SPEC §13: the buyer learns their purchase is live (P6-05).
    await safeCreateNotification({
      userId: user.id,
      type: "ENROLLMENT_CONFIRMED",
      params: { courseTitle: course.title, courseSlug: course.slug },
    });

    return { ok: true, enrollmentId: enrollment.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      // userId+courseId already enrolled — the row exists, nothing to redo.
      return { ok: false, error: "duplicate" };
    }
    throw error;
  }
}

/**
 * Sets an enrollment to ACTIVE or COMPLETED (P6-06, spec §14.2). COMPLETED
 * stamps completedAt; reverting to ACTIVE clears it — the completion rules
 * engine (P4-03) remains the automatic path, this is the admin override.
 */
export async function adminSetEnrollmentStatusAction(
  enrollmentId: unknown,
  status: unknown,
): Promise<
  { ok: true; status: "ACTIVE" | "COMPLETED" } | { ok: false; error: AdminEnrollmentActionError }
> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof enrollmentId !== "string" || enrollmentId.length === 0) {
    return { ok: false, error: "not_found" };
  }
  if (!isValidAdminEnrollmentStatus(status)) {
    return { ok: false, error: "invalid_input" };
  }

  const target = await findAdminEnrollmentTarget(enrollmentId);
  if (!target) return { ok: false, error: "not_found" };

  await db.enrollment.update({
    where: { id: target.id },
    data: {
      status,
      completedAt: status === "COMPLETED" ? new Date() : null,
    },
  });

  logger.info("Admin set enrollment status", {
    actingUserId: gate.actingUserId,
    enrollmentId: target.id,
    status,
  });
  return { ok: true, status };
}

/**
 * Records or edits the offline payment for an enrollment (P6-06): creates
 * the payment when none exists ("record payment"), otherwise updates the
 * collected amount, method, reference, note, and collection date. Status and
 * refund history are owned by the refund action — edits can't resurrect a
 * refunded payment as paid.
 */
export async function adminUpsertPaymentAction(
  enrollmentId: unknown,
  input: unknown,
): Promise<AdminEnrollmentMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof enrollmentId !== "string" || enrollmentId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const parsed = paymentInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const payment = parsed.data;

  const target = await findAdminEnrollmentTarget(enrollmentId);
  if (!target) return { ok: false, error: "not_found" };

  const existing = await db.payment.findUnique({
    where: { enrollmentId: target.id },
    select: { id: true },
  });

  if (existing) {
    await db.payment.update({
      where: { id: existing.id },
      data: {
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference,
        note: payment.note,
        paidAt: payment.paidAt,
      },
    });
  } else {
    const course = await db.course.findUnique({
      where: { id: target.courseId },
      select: { currency: true },
    });
    await db.payment.create({
      data: {
        enrollmentId: target.id,
        amount: payment.amount,
        currency: course?.currency ?? "USD",
        method: payment.method,
        reference: payment.reference,
        note: payment.note,
        paidAt: payment.paidAt,
        recordedById: gate.actingUserId,
      },
    });
  }

  logger.info("Admin recorded offline payment", {
    actingUserId: gate.actingUserId,
    enrollmentId: target.id,
    amount: payment.amount,
    method: payment.method,
    updated: Boolean(existing),
  });
  return { ok: true };
}

/**
 * Marks an enrollment's offline payment as refunded (P6-06, spec §14.2
 * "financial management"): the row is kept for the audit trail, the status
 * flips to REFUNDED, and revenue reporting stops counting it. Requires an
 * existing PAID payment — nothing to refund otherwise.
 */
export async function adminRefundPaymentAction(
  enrollmentId: unknown,
): Promise<AdminEnrollmentMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof enrollmentId !== "string" || enrollmentId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const target = await findAdminEnrollmentTarget(enrollmentId);
  if (!target) return { ok: false, error: "not_found" };

  const violation = refundViolation(target.payment);
  if (violation) return { ok: false, error: violation };

  await db.payment.update({
    where: { enrollmentId: target.id },
    data: { status: "REFUNDED", refundedAt: new Date() },
  });

  logger.info("Admin refunded offline payment", {
    actingUserId: gate.actingUserId,
    enrollmentId: target.id,
  });
  return { ok: true };
}

/**
 * Removes an enrollment and everything attached to it (P6-06): progress,
 * payment, and certificates cascade in the database. Access to the course
 * disappears with the row — the operator's lever when a purchase was
 * recorded in error.
 */
export async function adminDeleteEnrollmentAction(
  enrollmentId: unknown,
): Promise<AdminEnrollmentMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof enrollmentId !== "string" || enrollmentId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const target = await findAdminEnrollmentTarget(enrollmentId);
  if (!target) return { ok: false, error: "not_found" };

  await db.enrollment.delete({ where: { id: target.id } });

  logger.info("Admin deleted enrollment", {
    actingUserId: gate.actingUserId,
    enrollmentId: target.id,
    userId: target.userId,
    courseId: target.courseId,
  });
  return { ok: true };
}
