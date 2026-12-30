"use server";

import { headers } from "next/headers";

import { db } from "@/lib/db";
import { completeEnrollmentIfEligible } from "@/lib/assessments";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";

export type MarkCompleteResult =
  | { ok: true; courseCompleted: boolean; certificateVerificationId: string | null }
  | {
      ok: false;
      error: "unauthenticated" | "not_enrolled" | "not_found" | "quiz_lesson" | "rate_limited";
    };

export type ProgressResult =
  | { ok: true }
  | {
      ok: false;
      error: "unauthenticated" | "not_enrolled" | "not_found" | "invalid" | "rate_limited";
    };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

/** Resolves the user's enrollment row for (lessonId) — or null. */
async function enrollmentForLesson(userId: string, lessonId: string) {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      type: true,
      sectionId: true,
      section: { select: { courseId: true } },
    },
  });
  if (!lesson) return { lesson: null, enrollment: null };

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: lesson.section.courseId } },
    select: { id: true, courseId: true },
  });
  return { lesson, enrollment };
}

/**
 * Marks a lesson completed (P3-03). Server-side only:
 *  - requires an authenticated ACTIVE user;
 *  - requires an existing enrollment for the lesson's course;
 *  - QUIZ lessons are completed exclusively by passing their quiz
 *     (P4-01) — manual completion is rejected;
 *  - upserts the progress row (idempotent re-clicks are no-ops);
 *  - after every completion the Phase 4 completion-rules engine
 *     (mandatory lessons + passed quizzes) re-evaluates the course and,
 *     when it passes, marks the enrollment COMPLETED and issues the
 *     certificate (P4-03, P4-04).
 */
export async function markLessonCompleteAction(lessonId: unknown): Promise<MarkCompleteResult> {
  if (typeof lessonId !== "string" || lessonId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { lesson, enrollment } = await enrollmentForLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "not_found" };
  if (lesson.type === "QUIZ") return { ok: false, error: "quiz_lesson" };
  if (!enrollment) return { ok: false, error: "not_enrolled" };

  await db.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
    update: { completedAt: new Date() },
    create: { enrollmentId: enrollment.id, lessonId, completedAt: new Date() },
  });

  // Phase 4 completion rules: mandatory lessons + passed quizzes (P4-03).
  const { courseCompleted, certificateVerificationId } = await completeEnrollmentIfEligible(
    user.id,
    enrollment.courseId,
  );

  if (courseCompleted) {
    logger.info("Enrollment completed", {
      userId: user.id,
      courseId: enrollment.courseId,
    });
  }

  return { ok: true, courseCompleted, certificateVerificationId };
}

/** Saves the video playback position for resume (P3-03). */
export async function saveVideoPositionAction(
  lessonId: unknown,
  seconds: unknown,
): Promise<ProgressResult> {
  if (typeof lessonId !== "string" || typeof seconds !== "number" || !Number.isFinite(seconds)) {
    return { ok: false, error: "invalid" };
  }
  const safeSeconds = Math.max(0, Math.min(Math.floor(seconds), 24 * 60 * 60));

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { lesson, enrollment } = await enrollmentForLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "not_found" };
  if (!enrollment) return { ok: false, error: "not_enrolled" };

  await db.lessonProgress.upsert({
    where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
    update: { videoPositionSeconds: safeSeconds },
    create: { enrollmentId: enrollment.id, lessonId, videoPositionSeconds: safeSeconds },
  });

  return { ok: true };
}

export type BookmarkResult =
  | { ok: true; bookmarked: boolean }
  | { ok: false; error: "unauthenticated" | "not_enrolled" | "not_found" | "rate_limited" };

/** Toggles a per-lesson bookmark (P3-04). */
export async function toggleBookmarkAction(lessonId: unknown): Promise<BookmarkResult> {
  if (typeof lessonId !== "string" || lessonId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { lesson, enrollment } = await enrollmentForLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "not_found" };
  if (!enrollment) return { ok: false, error: "not_enrolled" };

  const existing = await db.bookmark.findUnique({
    where: { userId_lessonId: { userId: user.id, lessonId } },
    select: { id: true },
  });

  if (existing) {
    await db.bookmark.delete({ where: { id: existing.id } });
    return { ok: true, bookmarked: false };
  }

  await db.bookmark.create({ data: { userId: user.id, lessonId } });
  return { ok: true, bookmarked: true };
}

export type NoteResult =
  | { ok: true }
  | {
      ok: false;
      error:
        "unauthenticated" | "not_enrolled" | "not_found" | "invalid" | "too_long" | "rate_limited";
    };

/** Adds a personal note for a lesson (P3-04). */
export async function addNoteAction(lessonId: unknown, body: unknown): Promise<NoteResult> {
  if (typeof lessonId !== "string" || typeof body !== "string" || body.trim().length === 0) {
    return { ok: false, error: "invalid" };
  }
  const trimmed = body.trim();
  if (trimmed.length > 2000) return { ok: false, error: "too_long" };

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { lesson, enrollment } = await enrollmentForLesson(user.id, lessonId);
  if (!lesson) return { ok: false, error: "not_found" };
  if (!enrollment) return { ok: false, error: "not_enrolled" };

  await db.learningNote.create({
    data: { userId: user.id, lessonId, body: trimmed },
  });
  return { ok: true };
}

/** Deletes one of the user's own notes (P3-04). */
export async function deleteNoteAction(noteId: unknown): Promise<NoteResult> {
  if (typeof noteId !== "string" || noteId.length === 0) {
    return { ok: false, error: "invalid" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  // Ownership check: only the author's own note may be deleted.
  const note = await db.learningNote.findUnique({
    where: { id: noteId },
    select: { userId: true },
  });
  if (!note || note.userId !== user.id) return { ok: false, error: "not_found" };

  await db.learningNote.delete({ where: { id: noteId } });
  return { ok: true };
}

export type WishlistResult =
  | { ok: true; saved: boolean }
  | { ok: false; error: "unauthenticated" | "not_found" | "already_enrolled" | "rate_limited" };

/** Toggles a course in the user's wishlist (P3-05). */
export async function toggleWishlistAction(courseId: unknown): Promise<WishlistResult> {
  if (typeof courseId !== "string" || courseId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("progress", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, status: true },
  });
  if (!course || course.status !== "PUBLISHED") return { ok: false, error: "not_found" };

  const existing = await db.wishlistItem.findUnique({
    where: { userId_courseId: { userId: user.id, courseId } },
    select: { id: true },
  });

  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
    return { ok: true, saved: false };
  }

  await db.wishlistItem.create({ data: { userId: user.id, courseId } });
  return { ok: true, saved: true };
}
