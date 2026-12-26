import "server-only";

import { db } from "@/lib/db";

/**
 * Learning data layer (Phase 3 — P3-01 … P3-05). All queries are
 * server-side and always scoped to the requesting user's own enrollments,
 * bookmarks, notes, and wishlist.
 */

export interface DashboardStats {
  enrolledCount: number;
  inProgressCount: number;
  completedCount: number;
  learningHours: number;
  bookmarkCount: number;
  noteCount: number;
  certificateCount: number;
}

export interface ContinueLearningItem {
  courseSlug: string;
  courseTitle: string;
  nextLessonId: string;
  nextLessonTitle: string;
  progressPercent: number;
  lastActivity: Date;
}

/** Dashboard overview stats (P3-01, P4-04). */
export async function getDashboardStats(userId: string): Promise<DashboardStats> {
  const [enrollments, counts] = await Promise.all([
    db.enrollment.findMany({
      where: { userId },
      select: { status: true },
    }),
    Promise.all([
      db.bookmark.count({ where: { userId } }),
      db.learningNote.count({ where: { userId } }),
      db.certificate.count({ where: { userId } }),
    ]),
  ]);

  // Completed lessons joined to durations for real learning hours.
  const completed = await db.lessonProgress.findMany({
    where: { enrollment: { userId }, completedAt: { not: null } },
    select: {
      lesson: { select: { durationMinutes: true } },
    },
  });
  const minutes = completed.reduce(
    (sum, row) => sum + (row.lesson.durationMinutes ?? 0),
    0,
  );

  return {
    enrolledCount: enrollments.length,
    inProgressCount: enrollments.filter((e) => e.status === "ACTIVE").length,
    completedCount: enrollments.filter((e) => e.status === "COMPLETED").length,
    learningHours: Math.round(minutes / 60),
    bookmarkCount: counts[0],
    noteCount: counts[1],
    certificateCount: counts[2],
  };
}

/** Progress percentage for an enrollment: completed lessons / total lessons. */
export async function courseProgressPercent(
  userId: string,
  courseId: string,
): Promise<number> {
  const [total, done] = await Promise.all([
    db.lesson.count({
      where: { section: { courseId } },
    }),
    db.lessonProgress.count({
      where: { enrollment: { userId, courseId }, completedAt: { not: null } },
    }),
  ]);
  if (total === 0) return 0;
  return Math.round((done / total) * 100);
}

/** Continue-learning list: in-progress courses + their next lesson (P3-01). */
export async function getContinueLearning(userId: string): Promise<ContinueLearningItem[]> {
  const enrollments = await db.enrollment.findMany({
    where: { userId, status: "ACTIVE" },
    select: {
      courseId: true,
      updatedAt: true,
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          sections: {
            orderBy: { orderIndex: "asc" },
            select: {
              lessons: { orderBy: { orderIndex: "asc" }, select: { id: true, title: true } },
            },
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 4,
  });

  const items: ContinueLearningItem[] = [];
  for (const enrollment of enrollments) {
    const lessons = enrollment.course.sections.flatMap((s) => s.lessons);
    if (lessons.length === 0) continue;

    const progressRows = await db.lessonProgress.findMany({
      where: { enrollment: { userId, courseId: enrollment.courseId } },
      select: { lessonId: true, completedAt: true },
    });
    const completedIds = new Set(
      progressRows.filter((r) => r.completedAt).map((r) => r.lessonId),
    );
    const next = lessons.find((lesson) => !completedIds.has(lesson.id)) ?? lessons[lessons.length - 1]!;
    const percent = Math.round((completedIds.size / lessons.length) * 100);

    items.push({
      courseSlug: enrollment.course.slug,
      courseTitle: enrollment.course.title,
      nextLessonId: next.id,
      nextLessonTitle: next.title,
      progressPercent: percent,
      lastActivity: enrollment.updatedAt,
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// My Courses (P3-05)
// ---------------------------------------------------------------------------

export interface WishlistCourseRow {
  courseId: string;
  course: {
    id: string;
    slug: string;
    title: string;
    shortDescription: string;
    instructorName: string;
    level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
    estimatedMinutes: number;
    pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
    price: string | null;
    currency: string | null;
  };
}

export interface MyCourseCard {
  courseId: string;
  slug: string;
  title: string;
  shortDescription: string;
  instructorName: string;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  estimatedMinutes: number;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  status: "ACTIVE" | "COMPLETED";
  progressPercent: number;
  nextLessonId: string | null;
}

/** All of the user's enrollments with progress + next lesson (P3-05 tabs). */
export async function getMyCourses(userId: string): Promise<MyCourseCard[]> {
  const enrollments = await db.enrollment.findMany({
    where: { userId },
    select: {
      status: true,
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          shortDescription: true,
          instructorName: true,
          level: true,
          estimatedMinutes: true,
          pricingModel: true,
          sections: {
            orderBy: { orderIndex: "asc" },
            select: {
              lessons: { orderBy: { orderIndex: "asc" }, select: { id: true } },
            },
          },
        },
      },
    },
    orderBy: { enrolledAt: "desc" },
  });

  const cards: MyCourseCard[] = [];
  for (const enrollment of enrollments) {
    const lessons = enrollment.course.sections.flatMap((s) => s.lessons);
    const progressRows = await db.lessonProgress.findMany({
      where: { enrollment: { userId, courseId: enrollment.course.id } },
      select: { lessonId: true, completedAt: true },
    });
    const completedIds = new Set(
      progressRows.filter((r) => r.completedAt).map((r) => r.lessonId),
    );
    const next = lessons.find((lesson) => !completedIds.has(lesson.id)) ?? null;
    const percent = lessons.length
      ? Math.round((completedIds.size / lessons.length) * 100)
      : 0;

    cards.push({
      courseId: enrollment.course.id,
      slug: enrollment.course.slug,
      title: enrollment.course.title,
      shortDescription: enrollment.course.shortDescription,
      instructorName: enrollment.course.instructorName,
      level: enrollment.course.level,
      estimatedMinutes: enrollment.course.estimatedMinutes,
      pricingModel: enrollment.course.pricingModel,
      status: enrollment.status,
      progressPercent: percent,
      nextLessonId: next?.id ?? null,
    });
  }
  return cards;
}

/** Wishlist (saved courses) for the My Courses "saved" tab (P3-05). */
export async function getWishlist(userId: string): Promise<WishlistCourseRow[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      courseId: true,
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          shortDescription: true,
          instructorName: true,
          level: true,
          estimatedMinutes: true,
          pricingModel: true,
          price: true,
          currency: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    courseId: row.courseId,
    course: {
      ...row.course,
      price: row.course.price === null ? null : String(row.course.price),
    },
  }));
}

// ---------------------------------------------------------------------------
// Course player (P3-02, P3-03)
// ---------------------------------------------------------------------------

export interface PlayerLesson {
  id: string;
  type: "VIDEO" | "TEXT" | "RESOURCE" | "EXTERNAL" | "QUIZ";
  title: string;
  content: string | null;
  videoUrl: string | null;
  externalUrl: string | null;
  durationMinutes: number | null;
  orderIndex: number;
  isPreview: boolean;
  isMandatory: boolean;
  resources: { id: string; title: string; url: string; kind: "DOWNLOAD" | "LINK" }[];
}

export interface PlayerSection {
  id: string;
  title: string;
  orderIndex: number;
  lessons: PlayerLesson[];
}

export interface PlayerCourse {
  courseId: string;
  slug: string;
  title: string;
  instructorName: string;
  estimatedMinutes: number;
  sections: PlayerSection[];
  lessonIds: string[];
}

/** Full course content for an enrolled student (player + sidebar). */
export async function getPlayerCourse(userId: string, slug: string): Promise<PlayerCourse | null> {
  const enrollment = await db.enrollment.findFirst({
    where: { userId, course: { slug, status: "PUBLISHED" } },
    select: { course: { select: { id: true } } },
  });
  if (!enrollment) return null;

  const course = await db.course.findUnique({
    where: { id: enrollment.course.id },
    select: {
      id: true,
      slug: true,
      title: true,
      instructorName: true,
      estimatedMinutes: true,
      sections: {
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          title: true,
          orderIndex: true,
          lessons: {
            orderBy: { orderIndex: "asc" },
            select: {
              id: true,
              type: true,
              title: true,
              content: true,
              videoUrl: true,
              externalUrl: true,
              durationMinutes: true,
              orderIndex: true,
              isPreview: true,
              isMandatory: true,
              resources: { select: { id: true, title: true, url: true, kind: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return null;

  return {
    courseId: course.id,
    slug: course.slug,
    title: course.title,
    instructorName: course.instructorName,
    estimatedMinutes: course.estimatedMinutes,
    sections: course.sections.map((s) => ({
      id: s.id,
      title: s.title,
      orderIndex: s.orderIndex,
      lessons: s.lessons,
    })),
    lessonIds: course.sections.flatMap((s) => s.lessons.map((l) => l.id)),
  };
}

export interface LessonProgressInfo {
  completedAt: Date | null;
  videoPositionSeconds: number;
}

/** Progress map (lessonId → progress) for the user's enrollment in a course. */
export async function getProgressMap(
  userId: string,
  courseId: string,
): Promise<Map<string, LessonProgressInfo>> {
  const rows = await db.lessonProgress.findMany({
    where: { enrollment: { userId, courseId } },
    select: { lessonId: true, completedAt: true, videoPositionSeconds: true },
  });
  return new Map(
    rows.map((r) => [
      r.lessonId,
      { completedAt: r.completedAt, videoPositionSeconds: r.videoPositionSeconds },
    ]),
  );
}

/** The lesson to play, its neighbors, and the user's progress for it. */
export async function getLessonContext(userId: string, courseSlug: string, lessonId: string) {
  const course = await getPlayerCourse(userId, courseSlug);
  if (!course) return null;

  const index = course.lessonIds.indexOf(lessonId);
  if (index === -1) return null;

  const lesson = course.sections.flatMap((s) => s.lessons).find((l) => l.id === lessonId)!;
  const progressMap = await getProgressMap(userId, course.courseId);
  const progress = progressMap.get(lessonId) ?? null;

  const [bookmark, notes] = await Promise.all([
    db.bookmark.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
      select: { id: true, videoSeconds: true },
    }),
    db.learningNote.findMany({
      where: { userId, lessonId },
      orderBy: { createdAt: "asc" },
      select: { id: true, body: true, videoSeconds: true, createdAt: true },
    }),
  ]);

  return {
    course,
    lesson,
    prevLessonId: index > 0 ? course.lessonIds[index - 1] ?? null : null,
    nextLessonId:
      index < course.lessonIds.length - 1 ? course.lessonIds[index + 1] ?? null : null,
    progress,
    bookmark,
    notes,
    progressMap,
  };
}

/** Whether the user has saved (wishlisted) a course. */
export async function isCourseSaved(userId: string, courseId: string): Promise<boolean> {
  const row = await db.wishlistItem.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true },
  });
  return row !== null;
}
