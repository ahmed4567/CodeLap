import "server-only";

import { db } from "@/lib/db";
import {
  ADMIN_ENROLLMENTS_PAGE_SIZE,
  type AdminEnrollmentsQuery,
  type AdminEnrollmentSort,
} from "@/lib/validations/admin-enrollments";

/**
 * Data layer for admin enrollment + offline payment management (P6-06,
 * APP_SPEC §14.2). Read-only queries; like the rest of the admin area it runs
 * per request without caching so the operator always sees live database
 * state. All mutations go through `src/actions/admin-enrollments.ts`, which
 * re-authorizes the ADMIN role on every call.
 */

export interface AdminEnrollmentPaymentListItem {
  amount: number;
  currency: string;
  method: string;
  status: "PAID" | "REFUNDED";
  paidAt: Date;
}

export interface AdminEnrollmentListItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  courseTitle: string;
  courseSlug: string;
  coursePricingModel: string;
  status: "ACTIVE" | "COMPLETED";
  enrolledAt: Date;
  payment: AdminEnrollmentPaymentListItem | null;
}

export interface AdminEnrollmentsListResult {
  items: AdminEnrollmentListItem[];
  total: number;
  page: number;
  pageCount: number;
}

function listWhere(query: Pick<AdminEnrollmentsQuery, "q" | "status" | "payment">) {
  const clauses: Record<string, unknown>[] = [];
  if (query.q) {
    clauses.push({
      OR: [
        {
          user: {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
            ],
          },
        },
        { course: { title: { contains: query.q, mode: "insensitive" } } },
        { course: { slug: { contains: query.q, mode: "insensitive" } } },
      ],
    });
  }
  if (query.status) clauses.push({ status: query.status });
  if (query.payment === "PAID") clauses.push({ payment: { status: "PAID" } });
  if (query.payment === "REFUNDED") clauses.push({ payment: { status: "REFUNDED" } });
  if (query.payment === "NONE") clauses.push({ payment: null });
  return clauses.length > 0 ? { AND: clauses } : {};
}

const ORDER: Record<AdminEnrollmentSort, Record<string, unknown>[]> = {
  newest: [{ enrolledAt: "desc" }],
  oldest: [{ enrolledAt: "asc" }],
  course: [{ course: { title: "asc" } }, { enrolledAt: "desc" }],
};

/** Enrollments (the courses users bought) with search, filters, pagination. */
export async function listAdminEnrollments(
  query: AdminEnrollmentsQuery,
): Promise<AdminEnrollmentsListResult> {
  const where = listWhere(query);
  const total = await db.enrollment.count({ where });

  const pageSize = ADMIN_ENROLLMENTS_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Out-of-range pages (e.g. stale links) clamp to the last real page.
  const page = Math.min(query.page, pageCount);

  const rows = await db.enrollment.findMany({
    where,
    orderBy: ORDER[query.sort],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      status: true,
      enrolledAt: true,
      user: { select: { id: true, name: true, email: true } },
      course: { select: { title: true, slug: true, pricingModel: true } },
      payment: {
        select: { amount: true, currency: true, method: true, status: true, paidAt: true },
      },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      userId: row.user.id,
      userName: row.user.name,
      userEmail: row.user.email,
      courseTitle: row.course.title,
      courseSlug: row.course.slug,
      coursePricingModel: row.course.pricingModel,
      status: row.status,
      enrolledAt: row.enrolledAt,
      payment: row.payment
        ? {
            amount: Number(row.payment.amount),
            currency: row.payment.currency,
            method: row.payment.method,
            status: row.payment.status,
            paidAt: row.payment.paidAt,
          }
        : null,
    })),
    total,
    page,
    pageCount,
  };
}

export interface AdminEnrollmentDetail {
  id: string;
  status: "ACTIVE" | "COMPLETED";
  enrolledAt: Date;
  completedAt: Date | null;
  user: {
    id: string;
    name: string;
    email: string;
    status: "ACTIVE" | "SUSPENDED";
  };
  course: {
    id: string;
    title: string;
    slug: string;
    pricingModel: string;
    price: number | null;
    currency: string | null;
    status: string;
    instructorName: string;
  };
  payment: {
    id: string;
    amount: number;
    currency: string;
    method: string;
    status: "PAID" | "REFUNDED";
    paidAt: Date;
    refundedAt: Date | null;
    reference: string | null;
    note: string | null;
    recordedByName: string | null;
  } | null;
  lessonsTotal: number;
  lessonsCompleted: number;
  certificateId: string | null;
}

/** Full admin view of one enrollment; null when the id matches nothing. */
export async function getAdminEnrollmentDetail(
  enrollmentId: string,
): Promise<AdminEnrollmentDetail | null> {
  const enrollment = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      status: true,
      enrolledAt: true,
      completedAt: true,
      user: { select: { id: true, name: true, email: true, status: true } },
      course: {
        select: {
          id: true,
          title: true,
          slug: true,
          pricingModel: true,
          price: true,
          currency: true,
          status: true,
          instructorName: true,
        },
      },
      payment: {
        select: {
          id: true,
          amount: true,
          currency: true,
          method: true,
          status: true,
          paidAt: true,
          refundedAt: true,
          reference: true,
          note: true,
          recordedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!enrollment) return null;

  const [lessonsTotal, lessonsCompleted, certificate] = await Promise.all([
    db.lesson.count({ where: { section: { courseId: enrollment.course.id } } }),
    db.lessonProgress.count({
      where: { enrollmentId: enrollment.id, completedAt: { not: null } },
    }),
    db.certificate.findFirst({
      where: { userId: enrollment.user.id, courseId: enrollment.course.id },
      select: { id: true },
    }),
  ]);

  return {
    id: enrollment.id,
    status: enrollment.status,
    enrolledAt: enrollment.enrolledAt,
    completedAt: enrollment.completedAt,
    user: {
      id: enrollment.user.id,
      name: enrollment.user.name,
      email: enrollment.user.email,
      status: enrollment.user.status,
    },
    course: {
      id: enrollment.course.id,
      title: enrollment.course.title,
      slug: enrollment.course.slug,
      pricingModel: enrollment.course.pricingModel,
      price: enrollment.course.price === null ? null : Number(enrollment.course.price),
      currency: enrollment.course.currency,
      status: enrollment.course.status,
      instructorName: enrollment.course.instructorName,
    },
    payment: enrollment.payment
      ? {
          id: enrollment.payment.id,
          amount: Number(enrollment.payment.amount),
          currency: enrollment.payment.currency,
          method: enrollment.payment.method,
          status: enrollment.payment.status,
          paidAt: enrollment.payment.paidAt,
          refundedAt: enrollment.payment.refundedAt,
          reference: enrollment.payment.reference,
          note: enrollment.payment.note,
          recordedByName: enrollment.payment.recordedBy?.name ?? null,
        }
      : null,
    lessonsTotal,
    lessonsCompleted,
    certificateId: certificate?.id ?? null,
  };
}

/** The enrollment a mutation will target, or null. Narrow selection for guards. */
export async function findAdminEnrollmentTarget(enrollmentId: string): Promise<{
  id: string;
  userId: string;
  courseId: string;
  status: "ACTIVE" | "COMPLETED";
  payment: { status: "PAID" | "REFUNDED" } | null;
} | null> {
  const enrollment = await db.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      userId: true,
      courseId: true,
      status: true,
      payment: { select: { status: true } },
    },
  });
  if (!enrollment) return null;
  return {
    id: enrollment.id,
    userId: enrollment.userId,
    courseId: enrollment.courseId,
    status: enrollment.status,
    payment: enrollment.payment ? { status: enrollment.payment.status } : null,
  };
}

// ---------------------------------------------------------------------------
// Pickers for the create-enrollment form
// ---------------------------------------------------------------------------

export interface EnrollableUser {
  id: string;
  name: string;
  email: string;
}

/** ACTIVE users for the create form (name order, bounded for the select). */
export async function listEnrollableUsers(limit = 200): Promise<EnrollableUser[]> {
  const rows = await db.user.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    take: limit,
    select: { id: true, name: true, email: true },
  });
  return rows;
}

export interface EnrollableCourse {
  id: string;
  title: string;
  slug: string;
  pricingModel: string;
  price: number | null;
  currency: string | null;
  status: string;
}

/** All courses for the create form — an admin may grant any course, any status. */
export async function listEnrollableCourses(): Promise<EnrollableCourse[]> {
  const rows = await db.course.findMany({
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      slug: true,
      pricingModel: true,
      price: true,
      currency: true,
      status: true,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    pricingModel: row.pricingModel,
    price: row.price === null ? null : Number(row.price),
    currency: row.currency,
    status: row.status,
  }));
}
