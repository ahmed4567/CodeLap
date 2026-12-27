import "server-only";

import { db } from "@/lib/db";
import type { AdminTargetUser } from "@/lib/admin-user-policy";
import {
  ADMIN_USERS_PAGE_SIZE,
  type AdminUsersQuery,
  type AdminUserSort,
} from "@/lib/validations/admin-users";

/**
 * Data layer for admin user management (P6-02, APP_SPEC §14.2). Read-only
 * queries; like the admin overview it runs per request without caching so the
 * operator always sees live database state. All mutations go through
 * `src/actions/admin-users.ts` with the policy guards.
 */

export interface AdminUserListItem {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  emailVerified: Date | null;
  enrollmentCount: number;
}

export interface AdminUsersListResult {
  items: AdminUserListItem[];
  total: number;
  page: number;
  pageCount: number;
}

function listWhere(query: Pick<AdminUsersQuery, "q" | "role" | "status">) {
  const clauses: Record<string, unknown>[] = [];
  if (query.q) {
    clauses.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { email: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  if (query.role) clauses.push({ role: query.role });
  if (query.status) clauses.push({ status: query.status });
  return clauses.length > 0 ? { AND: clauses } : {};
}

const ORDER: Record<AdminUserSort, { createdAt?: "asc" | "desc"; name?: "asc" | "desc" }[]> = {
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  name: [{ name: "asc" }, { createdAt: "desc" }],
};

/** Users list with search, filters, sort, and pagination (page size 10). */
export async function listAdminUsers(query: AdminUsersQuery): Promise<AdminUsersListResult> {
  const where = listWhere(query);
  const total = await db.user.count({ where });

  const pageSize = ADMIN_USERS_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Out-of-range pages (e.g. stale links after deletions) clamp to the last
  // real page instead of rendering an empty table.
  const page = Math.min(query.page, pageCount);

  const rows = await db.user.findMany({
    where,
    orderBy: ORDER[query.sort],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      emailVerified: true,
      _count: { select: { enrollments: true } },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      status: row.status,
      createdAt: row.createdAt,
      emailVerified: row.emailVerified,
      enrollmentCount: row._count.enrollments,
    })),
    total,
    page,
    pageCount,
  };
}

export interface AdminUserDetail {
  id: string;
  name: string;
  email: string;
  emailVerified: Date | null;
  role: "STUDENT" | "INSTRUCTOR" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  preferredLocale: "en" | "ar";
  enrollmentsTotal: number;
  enrollmentsCompleted: number;
  certificates: number;
  quizAttempts: number;
}

/** Full admin view of one user; null when the id matches no user. */
export async function getAdminUserDetail(userId: string): Promise<AdminUserDetail | null> {
  const [user, enrollmentsCompleted] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        role: true,
        status: true,
        createdAt: true,
        profile: { select: { preferredLocale: true } },
        _count: {
          select: { enrollments: true, certificates: true, quizAttempts: true },
        },
      },
    }),
    db.enrollment.count({ where: { userId, status: "COMPLETED" } }),
  ]);
  if (!user) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    preferredLocale: user.profile?.preferredLocale ?? "en",
    enrollmentsTotal: user._count.enrollments,
    enrollmentsCompleted,
    certificates: user._count.certificates,
    quizAttempts: user._count.quizAttempts,
  };
}

/** Count of ACTIVE admins other than the given user (last-admin guard). */
export async function countOtherActiveAdmins(excludeUserId: string): Promise<number> {
  return db.user.count({
    where: { role: "ADMIN", status: "ACTIVE", id: { not: excludeUserId } },
  });
}

/** The user a mutation will target, or null. Narrow selection for guards. */
export async function findAdminUserTarget(userId: string): Promise<AdminTargetUser | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, status: true },
  });
  return user;
}
