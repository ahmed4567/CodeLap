import "server-only";

import { db } from "@/lib/db";
import {
  ADMIN_CATEGORIES_PAGE_SIZE,
  type AdminCategoriesQuery,
  type AdminCategorySort,
} from "@/lib/validations/admin-categories";

/**
 * Data layer for admin category management (P6-03, APP_SPEC §14.4).
 * Read-only queries; like the rest of the admin area it runs per request
 * without caching so the operator always sees live database state. All
 * mutations go through `src/actions/admin-categories.ts`, which
 * re-authorizes the ADMIN role on every call.
 */

export interface AdminCategoryListItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isFeatured: boolean;
  orderIndex: number;
  courseCount: number;
  createdAt: Date;
}

export interface AdminCategoriesListResult {
  items: AdminCategoryListItem[];
  total: number;
  page: number;
  pageCount: number;
}

function listWhere(query: Pick<AdminCategoriesQuery, "q">) {
  const clauses: Record<string, unknown>[] = [];
  if (query.q) {
    clauses.push({
      OR: [
        { name: { contains: query.q, mode: "insensitive" } },
        { slug: { contains: query.q, mode: "insensitive" } },
      ],
    });
  }
  return clauses.length > 0 ? { AND: clauses } : {};
}

const ORDER: Record<AdminCategorySort, Record<string, unknown>[]> = {
  name: [{ name: "asc" }],
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
};

/** Categories with their course counts, search, sorts, and pagination. */
export async function listAdminCategories(
  query: AdminCategoriesQuery,
): Promise<AdminCategoriesListResult> {
  const where = listWhere(query);
  const total = await db.category.count({ where });

  const pageSize = ADMIN_CATEGORIES_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  // Out-of-range pages clamp to the last real page.
  const page = Math.min(query.page, pageCount);

  const rows = await db.category.findMany({
    where,
    orderBy: ORDER[query.sort],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isFeatured: true,
      orderIndex: true,
      createdAt: true,
      _count: { select: { courses: true } },
    },
  });

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description,
      isFeatured: row.isFeatured,
      orderIndex: row.orderIndex,
      courseCount: row._count.courses,
      createdAt: row.createdAt,
    })),
    total,
    page,
    pageCount,
  };
}

export interface AdminCategoryDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isFeatured: boolean;
  orderIndex: number;
  createdAt: Date;
  courseCount: number;
  courses: { id: string; title: string; slug: string; status: string }[];
}

/** Full admin view of one category with a sample of its courses. */
export async function getAdminCategoryDetail(
  categoryId: string,
): Promise<AdminCategoryDetail | null> {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      isFeatured: true,
      orderIndex: true,
      createdAt: true,
      _count: { select: { courses: true } },
      courses: {
        orderBy: { title: "asc" },
        take: 10,
        select: { id: true, title: true, slug: true, status: true },
      },
    },
  });
  if (!category) return null;

  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    description: category.description,
    isFeatured: category.isFeatured,
    orderIndex: category.orderIndex,
    createdAt: category.createdAt,
    courseCount: category._count.courses,
    courses: category.courses,
  };
}

/** The category a mutation will target, or null. Narrow selection for guards. */
export async function findAdminCategoryTarget(categoryId: string): Promise<{
  id: string;
  name: string;
  slug: string;
} | null> {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    select: { id: true, name: true, slug: true },
  });
  return category;
}

/** Courses still assigned to the category — blocks deletion when > 0. */
export async function countCategoryCourses(categoryId: string): Promise<number> {
  return db.course.count({ where: { categoryId } });
}

/** All categories for pickers (course forms). */
export async function listCategoryOptions(): Promise<
  { id: string; name: string; slug: string; orderIndex: number }[]
> {
  return db.category.findMany({
    orderBy: [{ orderIndex: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, orderIndex: true },
  });
}
