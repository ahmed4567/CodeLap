import "server-only";

import { db } from "@/lib/db";
import { buildMonthlyTrend, monthWindowStart, type TrendPoint } from "@/lib/admin-stats-math";

/**
 * Data layer for the admin overview (P6-01). Read-only queries; every number
 * is computed server-side from database state. The admin area is low-traffic
 * and operator-facing, so the stats intentionally run per request without
 * caching to always reflect the live database.
 */

export interface AdminOverviewStats {
  users: {
    total: number;
    active: number;
    suspended: number;
    admins: number;
    activeStudents: number;
    newThisMonth: number;
  };
  courses: {
    total: number;
    published: number;
    draft: number;
    archived: number;
  };
  enrollments: {
    total: number;
    inProgress: number;
    completed: number;
  };
  certificates: {
    total: number;
    revoked: number;
  };
  quizAttempts: {
    total: number;
    passed: number;
  };
  /**
   * Offline payments (decision D-01: collected offline, recorded by admins
   * from the enrollments area — P6-06). Revenue is the sum of PAID payments;
   * refunded payments keep their row but stop counting. USD is the only
   * recorded currency in the MVP, so the sums are exact.
   */
  revenue: {
    totalUsd: number;
    thisMonthUsd: number;
    paymentsCount: number;
    hasTransactions: boolean;
  };
}

/** UTC month boundary for "this month" counters. */
function startOfCurrentMonth(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function getAdminOverview(now = new Date()): Promise<AdminOverviewStats> {
  const monthStart = startOfCurrentMonth(now);

  const [
    usersTotal,
    usersActive,
    usersSuspended,
    admins,
    activeStudents,
    newThisMonth,
    coursesTotal,
    coursesPublished,
    coursesDraft,
    coursesArchived,
    enrollmentsTotal,
    enrollmentsInProgress,
    enrollmentsCompleted,
    certificatesTotal,
    certificatesRevoked,
    attemptsTotal,
    attemptsPassed,
    paidSum,
    paidThisMonthSum,
    paymentsCount,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { status: "ACTIVE" } }),
    db.user.count({ where: { status: "SUSPENDED" } }),
    db.user.count({ where: { role: "ADMIN" } }),
    db.user.count({ where: { role: "STUDENT", status: "ACTIVE" } }),
    db.user.count({ where: { createdAt: { gte: monthStart } } }),
    db.course.count(),
    db.course.count({ where: { status: "PUBLISHED" } }),
    db.course.count({ where: { status: "DRAFT" } }),
    db.course.count({ where: { status: "ARCHIVED" } }),
    db.enrollment.count(),
    db.enrollment.count({ where: { status: "ACTIVE" } }),
    db.enrollment.count({ where: { status: "COMPLETED" } }),
    db.certificate.count(),
    db.certificate.count({ where: { revokedAt: { not: null } } }),
    db.quizAttempt.count(),
    db.quizAttempt.count({ where: { passed: true } }),
    db.payment.aggregate({ where: { status: "PAID" }, _sum: { amount: true } }),
    db.payment.aggregate({
      where: { status: "PAID", paidAt: { gte: monthStart } },
      _sum: { amount: true },
    }),
    db.payment.count(),
  ]);

  return {
    users: {
      total: usersTotal,
      active: usersActive,
      suspended: usersSuspended,
      admins,
      activeStudents,
      newThisMonth,
    },
    courses: {
      total: coursesTotal,
      published: coursesPublished,
      draft: coursesDraft,
      archived: coursesArchived,
    },
    enrollments: {
      total: enrollmentsTotal,
      inProgress: enrollmentsInProgress,
      completed: enrollmentsCompleted,
    },
    certificates: { total: certificatesTotal, revoked: certificatesRevoked },
    quizAttempts: { total: attemptsTotal, passed: attemptsPassed },
    revenue: {
      totalUsd: Number(paidSum._sum.amount ?? 0),
      thisMonthUsd: Number(paidThisMonthSum._sum.amount ?? 0),
      paymentsCount,
      hasTransactions: paymentsCount > 0,
    },
  };
}

/** Monthly enrollment counts for the last `months` calendar months (UTC). */
export async function getEnrollmentTrend(months = 6, now = new Date()): Promise<TrendPoint[]> {
  const windowSize = Math.min(Math.max(Math.floor(months), 1), 24);
  const since = monthWindowStart(now, windowSize);

  const rows = await db.enrollment.findMany({
    where: { enrolledAt: { gte: since } },
    select: { enrolledAt: true },
  });

  return buildMonthlyTrend(
    rows.map((row) => row.enrolledAt),
    windowSize,
    now,
  );
}

export interface AdminTopCourse {
  id: string;
  title: string;
  slug: string;
  status: string;
  enrollmentCount: number;
}

/** Courses with the most enrollments (ties broken by title via the DB order). */
export async function getTopCourses(limit = 4): Promise<AdminTopCourse[]> {
  const rows = await db.course.findMany({
    orderBy: [{ enrollments: { _count: "desc" } }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      _count: { select: { enrollments: true } },
    },
    take: limit,
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    status: row.status,
    enrollmentCount: row._count.enrollments,
  }));
}

export interface AdminRecentEnrollment {
  id: string;
  enrolledAt: Date;
  status: string;
  userName: string;
  userEmail: string;
  courseTitle: string;
  courseSlug: string;
}

/** Newest enrollments with the learner and course names for the overview list. */
export async function getRecentEnrollments(limit = 5): Promise<AdminRecentEnrollment[]> {
  const rows = await db.enrollment.findMany({
    orderBy: { enrolledAt: "desc" },
    select: {
      id: true,
      enrolledAt: true,
      status: true,
      user: { select: { name: true, email: true } },
      course: { select: { title: true, slug: true } },
    },
    take: limit,
  });

  return rows.map((row) => ({
    id: row.id,
    enrolledAt: row.enrolledAt,
    status: row.status,
    userName: row.user.name,
    userEmail: row.user.email,
    courseTitle: row.course.title,
    courseSlug: row.course.slug,
  }));
}
