import "server-only";

import { Prisma } from "@/generated/prisma/client";

import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { canModerateTo, canVoteHelpful, reviewAggregate } from "@/lib/review-policy";
import type { AdminReviewsQuery } from "@/lib/validations/reviews";
import { ADMIN_REVIEWS_PAGE_SIZE } from "@/lib/validations/reviews";

/**
 * Reviews data layer (P6-05, APP_SPEC §12). Eligibility is decision D-05:
 * only enrolled students may review a course; one review per student per
 * course; editing an APPROVED review resets it to PENDING (an admin
 * re-approves before it is public again). Only APPROVED reviews are public
 * and count toward Course.ratingAverage / ratingCount, which is recomputed
 * transactionally after every write that can change the approved set.
 */

type RatingClient = Pick<Prisma.TransactionClient, "courseReview" | "course">;

/** Recomputes the public rating aggregate from the APPROVED reviews. */
async function recomputeCourseRating(courseId: string, client: RatingClient = db): Promise<void> {
  const approved = await client.courseReview.findMany({
    where: { courseId, status: "APPROVED" },
    select: { rating: true },
  });
  const { average, count } = reviewAggregate(approved.map((row) => row.rating));
  await client.course.update({
    where: { id: courseId },
    data: { ratingAverage: average, ratingCount: count },
  });
}

export interface PublicReviewRow {
  id: string;
  authorId: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
  authorName: string;
  helpfulCount: number;
  viewerVoted: boolean;
}

/** The reviews section of the course details page: APPROVED only (P6-05). */
export async function listPublishedReviews(
  courseId: string,
  viewerId: string | null,
): Promise<PublicReviewRow[]> {
  const reviews = await db.courseReview.findMany({
    where: { courseId, status: "APPROVED" },
    orderBy: [{ helpfulCount: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      rating: true,
      comment: true,
      createdAt: true,
      updatedAt: true,
      helpfulCount: true,
      user: { select: { id: true, name: true } },
      votes: viewerId ? { where: { userId: viewerId }, select: { id: true } } : false,
    },
  });
  return reviews.map((review) => ({
    id: review.id,
    authorId: review.user.id,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    authorName: review.user.name,
    helpfulCount: review.helpfulCount,
    viewerVoted: viewerId ? review.votes.length > 0 : false,
  }));
}

export interface OwnReviewRow {
  id: string;
  rating: number;
  comment: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  updatedAt: Date;
}

/** The author's own review in any status, for the edit form. */
export async function getUserCourseReview(
  userId: string,
  courseId: string,
): Promise<OwnReviewRow | null> {
  const review = await db.courseReview.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: {
      id: true,
      rating: true,
      comment: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return review ?? null;
}

export type SubmitReviewOutcome = "created" | "updated" | "not_found" | "not_enrolled";

/**
 * Creates or edits a review. Rating bounds and comment length were validated
 * by the action; here the data layer enforces eligibility (D-05: an
 * enrollment must exist), the one-review-per-course rule (unique constraint
 * upsert), and the re-moderation-on-edit policy inside one transaction.
 */
export async function submitReview(
  userId: string,
  courseId: string,
  input: { rating: number; comment: string },
): Promise<SubmitReviewOutcome> {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true },
  });
  if (!course) return "not_found";

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true },
  });
  if (!enrollment) return "not_enrolled";

  const existing = await db.courseReview.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true },
  });

  await db.$transaction(async (tx) => {
    await tx.courseReview.upsert({
      where: { userId_courseId: { userId, courseId } },
      create: { userId, courseId, rating: input.rating, comment: input.comment },
      // Editing resets to PENDING so an admin re-approves the new text; the
      // moderation audit fields are cleared with it (APP_SPEC §12, §15).
      update: {
        rating: input.rating,
        comment: input.comment,
        status: "PENDING",
        moderatedAt: null,
        moderatedById: null,
      },
    });
    // An APPROVED review leaving the public set changes the aggregate.
    if (existing?.status === "APPROVED") {
      await recomputeCourseRating(courseId, tx);
    }
  });

  logger.info(existing ? "Review edited (re-moderation)" : "Review submitted", {
    userId,
    courseId,
  });
  return existing ? "updated" : "created";
}

/** Deletes the author's own review; aggregate recomputed if it was APPROVED. */
export async function deleteUserReview(userId: string, courseId: string): Promise<boolean> {
  const existing = await db.courseReview.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, status: true },
  });
  if (!existing) return false;

  await db.$transaction(async (tx) => {
    await tx.courseReview.delete({ where: { id: existing.id } });
    if (existing.status === "APPROVED") {
      await recomputeCourseRating(courseId, tx);
    }
  });
  return true;
}

export type VoteOutcome = "added" | "removed" | "not_found" | "own_review" | "not_approved";

/**
 * Toggles one helpful vote (APP_SPEC §12): non-authors on APPROVED reviews
 * only, one vote per user per review (unique constraint; a second press
 * removes it).
 */
export async function voteReviewHelpful(userId: string, reviewId: string): Promise<VoteOutcome> {
  const review = await db.courseReview.findUnique({
    where: { id: reviewId },
    select: { id: true, userId: true, status: true },
  });
  if (!review) return "not_found";
  if (!canVoteHelpful({ userId: review.userId, status: review.status }, userId)) {
    return review.userId === userId ? "own_review" : "not_approved";
  }

  try {
    await db.reviewVote.create({ data: { userId, reviewId } });
    await db.courseReview.update({
      where: { id: reviewId },
      data: { helpfulCount: { increment: 1 } },
    });
    return "added";
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "P2002") {
      // Toggle off: the unique(userId, reviewId) row already exists.
      await db.reviewVote.deleteMany({ where: { userId, reviewId } });
      await db.courseReview.update({
        where: { id: reviewId },
        data: { helpfulCount: { decrement: 1 } },
      });
      return "removed";
    }
    throw error;
  }
}

export interface AdminReviewRow {
  id: string;
  rating: number;
  comment: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: Date;
  updatedAt: Date;
  moderatedAt: Date | null;
  userName: string;
  userEmail: string;
  courseTitle: string;
  courseSlug: string;
  helpfulCount: number;
}

export interface AdminReviewsListing {
  items: AdminReviewRow[];
  total: number;
  page: number;
  pageCount: number;
}

/**
 * The moderation queue (P6-05, spec §14 admin area): search across course
 * title and reviewer name/email, status filter, sort, and pagination — all
 * through the validated URL query.
 */
export async function listAdminReviews(query: AdminReviewsQuery): Promise<AdminReviewsListing> {
  const where: Prisma.CourseReviewWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { course: { title: { contains: query.q, mode: "insensitive" } } },
            { user: { name: { contains: query.q, mode: "insensitive" } } },
            { user: { email: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.CourseReviewOrderByWithRelationInput =
    query.sort === "oldest"
      ? { createdAt: "asc" }
      : query.sort === "rating"
        ? { rating: "desc" }
        : { createdAt: "desc" };

  const [rows, total] = await Promise.all([
    db.courseReview.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * ADMIN_REVIEWS_PAGE_SIZE,
      take: ADMIN_REVIEWS_PAGE_SIZE,
      select: {
        id: true,
        rating: true,
        comment: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        moderatedAt: true,
        helpfulCount: true,
        user: { select: { name: true, email: true } },
        course: { select: { title: true, slug: true } },
      },
    }),
    db.courseReview.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      comment: row.comment,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      moderatedAt: row.moderatedAt,
      userName: row.user.name,
      userEmail: row.user.email,
      courseTitle: row.course.title,
      courseSlug: row.course.slug,
      helpfulCount: row.helpfulCount,
    })),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / ADMIN_REVIEWS_PAGE_SIZE)),
  };
}

export async function countPendingReviews(): Promise<number> {
  return db.courseReview.count({ where: { status: "PENDING" } });
}

export type ModerationOutcome = "approved" | "rejected" | "not_found" | "unchanged";

/**
 * Admin moderation write: status transition, moderatedAt/moderatedById
 * audit stamp, and the rating aggregate recompute — one transaction. Same-
 * status writes report `unchanged` and touch nothing.
 */
export async function moderateReview(
  adminId: string,
  reviewId: string,
  decision: "APPROVED" | "REJECTED",
): Promise<ModerationOutcome> {
  const review = await db.courseReview.findUnique({
    where: { id: reviewId },
    select: { id: true, status: true, courseId: true },
  });
  if (!review) return "not_found";
  if (!canModerateTo(review.status, decision)) return "unchanged";

  await db.$transaction(async (tx) => {
    await tx.courseReview.update({
      where: { id: reviewId },
      data: {
        status: decision,
        moderatedAt: new Date(),
        moderatedById: adminId,
      },
    });
    await recomputeCourseRating(review.courseId, tx);
  });

  logger.info("Review moderated", { reviewId, decision, adminId });
  return decision === "APPROVED" ? "approved" : "rejected";
}

/** Admin delete: removes the review (and its votes via cascade) + recompute. */
export async function adminDeleteReview(reviewId: string): Promise<boolean> {
  const review = await db.courseReview.findUnique({
    where: { id: reviewId },
    select: { id: true, courseId: true },
  });
  if (!review) return false;

  await db.$transaction(async (tx) => {
    await tx.courseReview.delete({ where: { id: reviewId } });
    await recomputeCourseRating(review.courseId, tx);
  });
  return true;
}
