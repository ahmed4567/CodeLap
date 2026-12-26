import "server-only";

import { db } from "@/lib/db";
import {
  DURATION_BUCKET_MINUTES,
  type CatalogQuery,
  type CourseLevelFilter,
  type DurationBucket,
} from "@/lib/validations/catalog";

/**
 * Catalog data layer (P2-02 … P2-04). All queries are read-only and
 * server-side; public listing content is cached with `unstable_cache` so
 * guests get fast responses without hammering the database.
 */

export interface CategoryOption {
  id: string;
  slug: string;
  name: string;
  isFeatured: boolean;
}

export interface CourseListItem {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  thumbnail: string | null;
  level: CourseLevelFilter;
  estimatedMinutes: number;
  language: string;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  price: string | null;
  currency: string | null;
  ratingAverage: number;
  ratingCount: number;
  instructorName: string;
  lessonCount: number;
  category: { slug: string; name: string };
}

export interface CourseListResult {
  items: CourseListItem[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

const courseCardSelect = {
  id: true,
  slug: true,
  title: true,
  shortDescription: true,
  thumbnail: true,
  level: true,
  estimatedMinutes: true,
  language: true,
  pricingModel: true,
  price: true,
  currency: true,
  ratingAverage: true,
  ratingCount: true,
  instructorName: true,
  category: { select: { slug: true, name: true } },
  sections: { select: { _count: { select: { lessons: true } } } },
} as const;

type CourseCardRow = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  thumbnail: string | null;
  level: CourseLevelFilter;
  estimatedMinutes: number;
  language: string;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  price: unknown;
  currency: string | null;
  ratingAverage: number;
  ratingCount: number;
  instructorName: string;
  category: { slug: string; name: string };
  sections: { _count: { lessons: number } }[];
};

function toListItem(row: CourseCardRow): CourseListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    shortDescription: row.shortDescription,
    thumbnail: row.thumbnail,
    level: row.level,
    estimatedMinutes: row.estimatedMinutes,
    language: row.language,
    pricingModel: row.pricingModel,
    price: row.price === null ? null : String(row.price),
    currency: row.currency,
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
    instructorName: row.instructorName,
    lessonCount: row.sections.reduce((sum, section) => sum + section._count.lessons, 0),
    category: row.category,
  };
}

/**
 * Sort orders (APP_SPEC §4.2). All typed: `pricingModel: "asc"` puts FREE
 * first because Postgres sorts enums by declaration order (FREE, PREMIUM,
 * SUBSCRIPTION in schema.prisma); `recommended` surfaces featured
 * categories first, then quality.
 */
function orderByFor(sort: CatalogQuery["sort"]) {
  switch (sort) {
    case "popular":
      return [{ ratingCount: "desc" as const }];
    case "rating":
      return [{ ratingAverage: "desc" as const }, { ratingCount: "desc" as const }];
    case "newest":
      return [{ createdAt: "desc" as const }];
    case "price-asc":
      return [{ pricingModel: "asc" as const }, { price: "asc" as const }];
    case "recommended":
    default:
      return [
        { category: { isFeatured: "desc" as const } },
        { ratingAverage: "desc" as const },
        { ratingCount: "desc" as const },
      ];
  }
}

function whereFor(query: CatalogQuery) {
  const conditions: Record<string, unknown> = { status: "PUBLISHED" };

  if (query.category) {
    conditions.category = { slug: query.category };
  }
  if (query.level) {
    conditions.level = query.level;
  }
  if (query.language) {
    conditions.language = query.language;
  }
  if (query.price === "free") {
    conditions.pricingModel = "FREE";
  } else if (query.price === "paid") {
    conditions.pricingModel = { in: ["PREMIUM", "SUBSCRIPTION"] };
  }
  if (query.rating !== undefined && query.rating > 0) {
    conditions.ratingAverage = { gte: query.rating };
  }
  if (query.duration) {
    const bucket = DURATION_BUCKET_MINUTES[query.duration as DurationBucket];
    conditions.estimatedMinutes = { gte: bucket.min, lt: bucket.max };
  }
  if (query.q) {
    // Search across title, descriptions, instructor, and category name.
    conditions.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { shortDescription: { contains: query.q, mode: "insensitive" } },
      { description: { contains: query.q, mode: "insensitive" } },
      { instructorName: { contains: query.q, mode: "insensitive" } },
      { category: { name: { contains: query.q, mode: "insensitive" } } },
    ];
  }

  return conditions;
}

const PAGE_SIZE = 9;

export async function listCourses(query: CatalogQuery): Promise<CourseListResult> {
  const where = whereFor(query);

  const [rows, total] = await Promise.all([
    db.course.findMany({
      where,
      select: courseCardSelect,
      orderBy: orderByFor(query.sort),
      skip: (query.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.course.count({ where }),
  ]);

  return {
    items: rows.map((row) => toListItem(row as unknown as CourseCardRow)),
    total,
    page: query.page,
    pageSize: PAGE_SIZE,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listCategories(): Promise<CategoryOption[]> {
  return db.category.findMany({
    orderBy: { orderIndex: "asc" },
    select: { id: true, slug: true, name: true, isFeatured: true },
  });
}

/** ids of courses the given user is enrolled in (any status). */
export async function enrolledCourseIds(userId: string): Promise<Set<string>> {
  const rows = await db.enrollment.findMany({
    where: { userId },
    select: { courseId: true },
  });
  return new Set(rows.map((row) => row.courseId));
}

// ---------------------------------------------------------------------------
// Course details (P2-04)
// ---------------------------------------------------------------------------

export interface CurriculumLesson {
  id: string;
  type: "VIDEO" | "TEXT" | "RESOURCE" | "EXTERNAL" | "QUIZ";
  title: string;
  durationMinutes: number | null;
  orderIndex: number;
  isMandatory: boolean;
  isPreview: boolean;
  resourceCount: number;
}

export interface CurriculumSection {
  id: string;
  title: string;
  orderIndex: number;
  lessons: CurriculumLesson[];
}

export interface CourseDetail {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  objectives: string[];
  prerequisites: string[];
  thumbnail: string | null;
  level: CourseLevelFilter;
  estimatedMinutes: number;
  language: string;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  price: string | null;
  currency: string | null;
  ratingAverage: number;
  ratingCount: number;
  instructorName: string;
  instructorBio: string | null;
  category: { slug: string; name: string };
  sections: CurriculumSection[];
  lessonCount: number;
  previewLessonCount: number;
}

export async function getCourseBySlug(slug: string): Promise<CourseDetail | null> {
  const course = await db.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: {
      category: { select: { slug: true, name: true } },
      sections: {
        orderBy: { orderIndex: "asc" },
        include: {
          lessons: {
            orderBy: { orderIndex: "asc" },
            include: { _count: { select: { resources: true } } },
          },
        },
      },
    },
  });

  if (!course) return null;

  const sections: CurriculumSection[] = course.sections.map((section) => ({
    id: section.id,
    title: section.title,
    orderIndex: section.orderIndex,
    lessons: section.lessons.map((lesson) => ({
      id: lesson.id,
      type: lesson.type,
      title: lesson.title,
      durationMinutes: lesson.durationMinutes,
      orderIndex: lesson.orderIndex,
      isMandatory: lesson.isMandatory,
      isPreview: lesson.isPreview,
      resourceCount: lesson._count.resources,
    })),
  }));

  const lessons = sections.flatMap((section) => section.lessons);

  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    shortDescription: course.shortDescription,
    description: course.description,
    objectives: course.objectives,
    prerequisites: course.prerequisites,
    thumbnail: course.thumbnail,
    level: course.level,
    estimatedMinutes: course.estimatedMinutes,
    language: course.language,
    pricingModel: course.pricingModel,
    price: course.price === null ? null : String(course.price),
    currency: course.currency,
    ratingAverage: course.ratingAverage,
    ratingCount: course.ratingCount,
    instructorName: course.instructorName,
    instructorBio: course.instructorBio,
    category: course.category,
    sections,
    lessonCount: lessons.length,
    previewLessonCount: lessons.filter((lesson) => lesson.isPreview).length,
  };
}

/** Active or completed enrollment of a user for a course, if any. */
export async function getEnrollment(userId: string, courseId: string) {
  return db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true, enrolledAt: true, completedAt: true },
  });
}
