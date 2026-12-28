import "server-only";

import { db } from "@/lib/db";
import {
  ADMIN_COURSES_PAGE_SIZE,
  type AdminCoursesQuery,
  type AdminCourseSort,
} from "@/lib/validations/admin-courses";

/**
 * Data layer for admin course management (P6-03, APP_SPEC §14.3).
 * Read-only queries; like the rest of the admin area it runs per request so
 * the operator always sees live database state. All mutations go through
 * `src/actions/admin-courses.ts`, which re-authorizes the ADMIN role on
 * every call and revalidates the public catalog cache.
 */

export interface AdminCourseListItem {
  id: string;
  title: string;
  slug: string;
  category: { name: string; slug: string };
  level: string;
  language: string;
  pricingModel: string;
  price: number | null;
  currency: string | null;
  status: string;
  enrollmentCount: number;
  sectionCount: number;
  createdAt: Date;
}

export interface AdminCoursesListResult {
  items: AdminCourseListItem[];
  total: number;
  page: number;
  pageCount: number;
}

function listWhere(query: Pick<AdminCoursesQuery, "q" | "category" | "status" | "pricing">) {
  const clauses: Record<string, unknown>[] = [];
  if (query.q) {
    clauses.push({
      OR: [
        { title: { contains: query.q, mode: "insensitive" } },
        { slug: { contains: query.q, mode: "insensitive" } },
        { instructorName: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  if (query.category) {
    clauses.push({ category: { slug: query.category } });
  }
  if (query.status) {
    clauses.push({ status: query.status });
  }
  if (query.pricing) {
    clauses.push({ pricingModel: query.pricing });
  }
  return clauses.length > 0 ? { AND: clauses } : {};
}

const ORDER: Record<AdminCourseSort, Record<string, unknown>[]> = {
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  title: [{ title: "asc" }],
  // Free courses (null price, FREE model) first, then paid by price.
  price: [{ pricingModel: "asc" }, { price: "asc" }],
};

/** Courses with enrollment/section counts, search, filters, sorts, pagination. */
export async function listAdminCourses(
  query: AdminCoursesQuery,
): Promise<AdminCoursesListResult> {
  const where = listWhere(query);
  const total = await db.course.count({ where });

  const pageSize = ADMIN_COURSES_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Out-of-range pages clamp to the last real page.
  const page = Math.min(query.page, pageCount);

  const rows = await db.course.findMany({
    where,
    orderBy: ORDER[query.sort],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      title: true,
      slug: true,
      category: { select: { name: true, slug: true } },
      level: true,
      language: true,
      pricingModel: true,
      price: true,
      currency: true,
      status: true,
      createdAt: true,
      _count: { select: { enrollments: true, sections: true } },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      category: row.category,
      level: row.level,
      language: row.language,
      pricingModel: row.pricingModel,
      price: row.price === null ? null : Number(row.price),
      currency: row.currency,
      status: row.status,
      enrollmentCount: row._count.enrollments,
      sectionCount: row._count.sections,
      createdAt: row.createdAt,
    })),
    total,
    page,
    pageCount,
  };
}

export interface AdminCourseLesson {
  id: string;
  title: string;
  type: string;
  orderIndex: number;
  isPreview: boolean;
}

export interface AdminCourseSection {
  id: string;
  title: string;
  orderIndex: number;
  lessons: AdminCourseLesson[];
}

export interface AdminCourseDetail {
  id: string;
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  objectives: string[];
  prerequisites: string[];
  categoryId: string;
  category: { name: string; slug: string };
  instructorName: string;
  instructorBio: string | null;
  level: string;
  estimatedMinutes: number;
  language: string;
  pricingModel: string;
  price: number | null;
  currency: string | null;
  status: string;
  ratingAverage: number;
  ratingCount: number;
  createdAt: Date;
  updatedAt: Date;
  sections: AdminCourseSection[];
  enrollmentCount: number;
  quizCount: number;
  certificateCount: number;
}

/** Full admin view of one course, including its curriculum and counters. */
export async function getAdminCourseDetail(
  courseId: string,
): Promise<AdminCourseDetail | null> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      title: true,
      slug: true,
      shortDescription: true,
      description: true,
      objectives: true,
      prerequisites: true,
      categoryId: true,
      category: { select: { name: true, slug: true } },
      instructorName: true,
      instructorBio: true,
      level: true,
      estimatedMinutes: true,
      language: true,
      pricingModel: true,
      price: true,
      currency: true,
      status: true,
      ratingAverage: true,
      ratingCount: true,
      createdAt: true,
      updatedAt: true,
      sections: {
        orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          orderIndex: true,
          lessons: {
            orderBy: [{ orderIndex: "asc" }, { createdAt: "asc" }],
            select: { id: true, title: true, type: true, orderIndex: true, isPreview: true },
          },
        },
      },
      _count: { select: { enrollments: true, quizzes: true, certificates: true } },
    },
  });
  if (!course) return null;

  return {
    id: course.id,
    title: course.title,
    slug: course.slug,
    shortDescription: course.shortDescription,
    description: course.description,
    objectives: course.objectives,
    prerequisites: course.prerequisites,
    categoryId: course.categoryId,
    category: course.category,
    instructorName: course.instructorName,
    instructorBio: course.instructorBio,
    level: course.level,
    estimatedMinutes: course.estimatedMinutes,
    language: course.language,
    pricingModel: course.pricingModel,
    price: course.price === null ? null : Number(course.price),
    currency: course.currency,
    status: course.status,
    ratingAverage: course.ratingAverage,
    ratingCount: course.ratingCount,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    sections: course.sections.map((section) => ({
      id: section.id,
      title: section.title,
      orderIndex: section.orderIndex,
      lessons: section.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        orderIndex: lesson.orderIndex,
        isPreview: lesson.isPreview,
      })),
    })),
    enrollmentCount: course._count.enrollments,
    quizCount: course._count.quizzes,
    certificateCount: course._count.certificates,
  };
}

/** The course a mutation will target, or null. Narrow selection for guards. */
export async function findAdminCourseTarget(courseId: string): Promise<{
  id: string;
  title: string;
  slug: string;
  status: string;
} | null> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, title: true, slug: true, status: true },
  });
  return course;
}

/**
 * Enrollments still attached to the course — blocks deletion when > 0: the
 * cascade would erase learners' access, progress, certificates, and the
 * offline-payment ledger (the audit trail for revenue), so the operator
 * archives instead.
 */
export async function countCourseEnrollments(courseId: string): Promise<number> {
  return db.enrollment.count({ where: { courseId } });
}
