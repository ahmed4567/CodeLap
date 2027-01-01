import "dotenv/config";

import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";

import { Prisma, PrismaClient } from "../src/generated/prisma/client";
import {
  demoCategories,
  demoCourseEstimatedMinutes,
  demoCourseId,
  demoCourses,
  demoLessonId,
  demoQuestionId,
  demoQuizId,
  demoResourceId,
  demoSectionId,
} from "../src/lib/demo-catalog";
import { demoPlans } from "../src/lib/demo-plans";
import { pgConnectionOptions } from "../src/lib/pg-connection";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — copy .env.example to .env and fill it in first");
}

const db = new PrismaClient({
  adapter: new PrismaPg(pgConnectionOptions(process.env.DATABASE_URL)),
});

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@codelap.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "ChangeMe123!";
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? "student@codelap.local";
const STUDENT_PASSWORD = process.env.STUDENT_PASSWORD ?? "Learn456!";
const INSTRUCTOR_EMAIL = process.env.INSTRUCTOR_EMAIL ?? "instructor@codelap.local";
const INSTRUCTOR_PASSWORD = process.env.INSTRUCTOR_PASSWORD ?? "Teach789!";

const BCRYPT_ROUNDS = 12;

/** The premium demo course the demo student "bought" offline (P6-06 seed). */
const DEMO_PURCHASE_COURSE_SLUG = "ui-ux-design";

interface SeedUser {
  email: string;
  name: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
  password: string;
}

const users: SeedUser[] = [
  { email: ADMIN_EMAIL, name: "Platform Admin", role: "ADMIN", password: ADMIN_PASSWORD },
  {
    email: INSTRUCTOR_EMAIL,
    name: "Demo Instructor",
    role: "INSTRUCTOR",
    password: INSTRUCTOR_PASSWORD,
  },
  { email: STUDENT_EMAIL, name: "Demo Student", role: "STUDENT", password: STUDENT_PASSWORD },
];

async function upsertUser(user: SeedUser) {
  const passwordHash = await bcrypt.hash(user.password, BCRYPT_ROUNDS);

  return db.user.upsert({
    where: { email: user.email },
    update: { name: user.name, role: user.role, passwordHash, status: "ACTIVE" },
    create: {
      email: user.email,
      name: user.name,
      role: user.role,
      passwordHash,
      status: "ACTIVE",
      profile: { create: {} },
    },
  });
}

/**
 * Demo catalog rows carry deterministic ids (`demo-…`) derived from the
 * course slug plus the section/lesson order, so re-running the seed updates
 * the same rows in place instead of duplicating them. This step deletes
 * rows whose id is no longer part of the current demo content: courses that
 * were removed, and sections/lessons/resources that no longer exist.
 * Orders in `src/lib/demo-catalog.ts` are therefore kept stable.
 */
async function removeStaleDemoRows() {
  const keepCourseIds = demoCourses.map((course) => demoCourseId(course.slug));
  const keepSectionIds = demoCourses.flatMap((course) =>
    course.sections.map((section) => demoSectionId(course.slug, section.order)),
  );
  const keepLessonIds = demoCourses.flatMap((course) =>
    course.sections.flatMap((section) =>
      section.lessons.map((lesson) => demoLessonId(course.slug, section.order, lesson.order)),
    ),
  );
  const keepResourceIds = demoCourses.flatMap((course) =>
    course.sections.flatMap((section) =>
      section.lessons.flatMap((lesson) =>
        (lesson.resources ?? []).map((_, index) =>
          demoResourceId(course.slug, section.order, lesson.order, index),
        ),
      ),
    ),
  );
  const keepQuizIds = demoCourses.map((course) => demoQuizId(course.slug));
  const keepQuestionIds = demoCourses.flatMap((course) =>
    course.sections.flatMap((section) =>
      section.lessons
        .filter((lesson) => lesson.type === "QUIZ")
        .flatMap((lesson) =>
          (lesson.quiz?.questions ?? []).map((_, index) => demoQuestionId(course.slug, index + 1)),
        ),
    ),
  );

  const removedQuestions = await db.quizQuestion.deleteMany({
    where: { id: { startsWith: "demo-quiz-", notIn: keepQuestionIds } },
  });
  const removedQuizzes = await db.quiz.deleteMany({
    where: { id: { startsWith: "demo-quiz-", notIn: keepQuizIds } },
  });
  const removedCourses = await db.course.deleteMany({
    where: { id: { startsWith: "demo-course-", notIn: keepCourseIds } },
  });
  const removedSections = await db.courseSection.deleteMany({
    where: { id: { startsWith: "demo-", notIn: keepSectionIds } },
  });
  const removedLessons = await db.lesson.deleteMany({
    where: { id: { startsWith: "demo-", notIn: keepLessonIds } },
  });
  const removedResources = await db.lessonResource.deleteMany({
    where: { id: { startsWith: "demo-", notIn: keepResourceIds } },
  });

  const removed =
    removedCourses.count +
    removedSections.count +
    removedLessons.count +
    removedResources.count +
    removedQuizzes.count +
    removedQuestions.count;
  if (removed > 0) {
    console.log(
      `Removed ${removed} stale demo catalog rows ` +
        `(${removedCourses.count} courses, ${removedSections.count} sections, ` +
        `${removedLessons.count} lessons, ${removedResources.count} resources, ` +
        `${removedQuizzes.count} quizzes, ${removedQuestions.count} questions)`,
    );
  }
}

async function seedCategories() {
  for (const category of demoCategories) {
    await db.category.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        isFeatured: category.isFeatured,
        orderIndex: category.orderIndex,
      },
      create: {
        slug: category.slug,
        name: category.name,
        description: category.description,
        isFeatured: category.isFeatured,
        orderIndex: category.orderIndex,
      },
    });
  }
  console.log(`Seeded ${demoCategories.length} categories`);
}

async function seedCatalog() {
  const categoryIds = new Map<string, string>();
  for (const category of demoCategories) {
    const row = await db.category.findUniqueOrThrow({
      where: { slug: category.slug },
      select: { id: true },
    });
    categoryIds.set(category.slug, row.id);
  }

  let sectionCount = 0;
  let lessonCount = 0;
  let resourceCount = 0;

  for (const course of demoCourses) {
    const courseId = demoCourseId(course.slug);
    const categoryId = categoryIds.get(course.categorySlug);
    if (!categoryId) {
      throw new Error(`unknown demo category slug: ${course.categorySlug}`);
    }

    const courseFields = {
      slug: course.slug,
      title: course.title,
      shortDescription: course.shortDescription,
      description: course.description,
      objectives: course.objectives ?? [],
      prerequisites: course.prerequisites ?? [],
      categoryId,
      instructorName: course.instructorName,
      instructorBio: course.instructorBio ?? null,
      level: course.level,
      estimatedMinutes: demoCourseEstimatedMinutes(course),
      language: course.language,
      pricingModel: course.pricingModel,
      price: course.price ?? null,
      currency: course.currency ?? null,
      status: course.status,
    };

    await db.course.upsert({
      where: { id: courseId },
      update: courseFields,
      create: { id: courseId, ...courseFields },
    });

    for (const section of course.sections) {
      const sectionId = demoSectionId(course.slug, section.order);
      await db.courseSection.upsert({
        where: { id: sectionId },
        update: { courseId, title: section.title, orderIndex: section.order },
        create: { id: sectionId, courseId, title: section.title, orderIndex: section.order },
      });
      sectionCount += 1;

      for (const lesson of section.lessons) {
        const lessonId = demoLessonId(course.slug, section.order, lesson.order);
        const lessonFields = {
          sectionId,
          type: lesson.type,
          title: lesson.title,
          content: lesson.content ?? null,
          videoUrl: lesson.videoUrl ?? null,
          externalUrl: lesson.externalUrl ?? null,
          durationMinutes: lesson.durationMinutes,
          orderIndex: lesson.order,
          isMandatory: lesson.isMandatory ?? true,
          isPreview: lesson.isPreview ?? false,
        };
        await db.lesson.upsert({
          where: { id: lessonId },
          update: lessonFields,
          create: { id: lessonId, ...lessonFields },
        });
        lessonCount += 1;

        for (const [index, resource] of (lesson.resources ?? []).entries()) {
          const resourceId = demoResourceId(course.slug, section.order, lesson.order, index);
          await db.lessonResource.upsert({
            where: { id: resourceId },
            update: { lessonId, title: resource.title, url: resource.url, kind: resource.kind },
            create: {
              id: resourceId,
              lessonId,
              title: resource.title,
              url: resource.url,
              kind: resource.kind,
            },
          });
          resourceCount += 1;
        }
      }
    }
  }

  console.log(
    `Seeded ${demoCourses.length} courses ` +
      `(${sectionCount} sections, ${lessonCount} lessons, ${resourceCount} resources)`,
  );
}

/**
 * Seeds the demo quizzes attached to QUIZ lessons (P4-01): one quiz per demo
 * course, keyed on the deterministic `demo-quiz-<slug>` id, with its questions
 * on `demo-quiz-<slug>-q<N>` ids. Upserts keep the run idempotent.
 */
async function seedQuizzes() {
  let questionCount = 0;

  for (const course of demoCourses) {
    for (const section of course.sections) {
      for (const lesson of section.lessons) {
        if (lesson.type !== "QUIZ" || !lesson.quiz) continue;

        const quizId = demoQuizId(course.slug);
        const courseId = demoCourseId(course.slug);
        const lessonId = demoLessonId(course.slug, section.order, lesson.order);
        const quizFields = {
          courseId,
          lessonId,
          title: lesson.quiz.title,
          description: lesson.quiz.description ?? null,
          passingScore: lesson.quiz.passingScore,
          timeLimitMinutes: lesson.quiz.timeLimitMinutes ?? null,
          attemptsAllowed: lesson.quiz.attemptsAllowed ?? null,
          randomize: lesson.quiz.randomize ?? false,
        };

        await db.quiz.upsert({
          where: { id: quizId },
          update: quizFields,
          create: { id: quizId, ...quizFields },
        });

        for (const [index, question] of lesson.quiz.questions.entries()) {
          const questionId = demoQuestionId(course.slug, index + 1);
          const questionFields = {
            quizId,
            type: question.type,
            prompt: question.prompt,
            options: question.options ?? Prisma.DbNull,
            correctAnswer: question.correctAnswer,
            explanation: question.explanation ?? null,
            orderIndex: index + 1,
          };

          await db.quizQuestion.upsert({
            where: { id: questionId },
            update: questionFields,
            create: { id: questionId, ...questionFields },
          });
          questionCount += 1;
        }
      }
    }
  }

  console.log(`Seeded ${questionCount} quiz questions across the demo courses`);
}

/**
 * Seeds the default subscription plans (P5-01). Upserts keyed on the stable
 * `slug` keep the run idempotent; plans are admin-managed platform data,
 * so — unlike demo catalog rows — unknown plan rows are never deleted.
 */
async function seedPlans() {
  for (const plan of demoPlans) {
    const planFields = {
      slug: plan.slug,
      name: plan.name,
      description: plan.description ?? null,
      interval: plan.interval,
      price: plan.price,
      currency: plan.currency,
      features: plan.features,
      isActive: plan.isActive,
      orderIndex: plan.orderIndex,
    };

    await db.subscriptionPlan.upsert({
      where: { slug: plan.slug },
      update: planFields,
      create: planFields,
    });
  }

  console.log(`Seeded ${demoPlans.length} subscription plans`);
}

/**
 * Demo purchase (P6-06, decision D-01): payments are collected offline and
 * recorded by admins. Seeds one purchase so the admin enrollments area, the
 * payment ledger, and revenue reporting have something real to show — the
 * demo student bought the premium UI/UX course by bank transfer. Deterministic
 * ids keep the run idempotent; deleting the demo course cascades the rows.
 */
async function seedDemoPurchase() {
  const student = await db.user.findUnique({ where: { email: STUDENT_EMAIL } });
  const admin = await db.user.findUnique({ where: { email: ADMIN_EMAIL } });
  const course = demoCourses.find((item) => item.slug === DEMO_PURCHASE_COURSE_SLUG);
  if (!student || !admin || !course) return;
  if (course.pricingModel !== "PREMIUM" || course.price === undefined) {
    console.warn(
      `Demo purchase skipped: ${DEMO_PURCHASE_COURSE_SLUG} is not a priced premium course`,
    );
    return;
  }

  const enrollmentId = `demo-enrollment-${course.slug}`;
  const courseId = demoCourseId(course.slug);
  const paymentFields = {
    amount: course.price,
    currency: course.currency ?? "USD",
    method: "BANK_TRANSFER" as const,
    reference: "demo-receipt-001",
    note: "Demo offline payment (bank transfer) seeded for the admin ledger.",
    status: "PAID" as const,
    recordedById: admin.id,
  };

  await db.enrollment.upsert({
    where: { id: enrollmentId },
    update: { userId: student.id, courseId, status: "ACTIVE" },
    create: { id: enrollmentId, userId: student.id, courseId, status: "ACTIVE" },
  });

  await db.payment.upsert({
    where: { enrollmentId },
    update: { ...paymentFields, refundedAt: null },
    create: { id: `demo-payment-${course.slug}`, enrollmentId, ...paymentFields },
  });

  console.log(`Seeded demo purchase: ${student.email} → ${course.slug}`);
}

/**
 * Demo reviews + notifications (P6-05): an approved review with a helpful
 * vote on the purchased course (with its rating aggregate maintained), a
 * pending review in the moderation queue, and an enrollment-confirmation
 * notification for the demo student. Deterministic ids + upserts, so
 * re-running the seed is idempotent.
 */
async function seedDemoReviews() {
  const student = await db.user.findUnique({ where: { email: STUDENT_EMAIL } });
  const admin = await db.user.findUnique({ where: { email: ADMIN_EMAIL } });
  const uxCourse = demoCourses.find((item) => item.slug === DEMO_PURCHASE_COURSE_SLUG);
  const webCourse = demoCourses.find((item) => item.slug === "web-development");
  if (!student || !admin || !uxCourse || !webCourse) return;

  const uxReviewId = `demo-review-${uxCourse.slug}`;
  const webReviewId = `demo-review-${webCourse.slug}`;

  // The demo student's second (free) enrollment feeds the pending review.
  await db.enrollment.upsert({
    where: { id: `demo-enrollment-${webCourse.slug}` },
    update: { userId: student.id, courseId: demoCourseId(webCourse.slug), status: "ACTIVE" },
    create: {
      id: `demo-enrollment-${webCourse.slug}`,
      userId: student.id,
      courseId: demoCourseId(webCourse.slug),
      status: "ACTIVE",
    },
  });

  // Approved review on the purchased course (already moderated by the admin).
  await db.courseReview.upsert({
    where: { id: uxReviewId },
    update: {
      rating: 5,
      comment: "Excellent, practical course — the prototyping project alone was worth it.",
      status: "APPROVED",
      moderatedAt: new Date(),
      moderatedById: admin.id,
      helpfulCount: 1,
    },
    create: {
      id: uxReviewId,
      userId: student.id,
      courseId: demoCourseId(uxCourse.slug),
      rating: 5,
      comment: "Excellent, practical course — the prototyping project alone was worth it.",
      status: "APPROVED",
      moderatedAt: new Date(),
      moderatedById: admin.id,
      helpfulCount: 1,
    },
  });

  // One helpful vote from the admin — authors cannot vote for their own.
  await db.reviewVote.upsert({
    where: { userId_reviewId: { userId: admin.id, reviewId: uxReviewId } },
    update: {},
    create: { id: `demo-review-vote-${uxCourse.slug}`, userId: admin.id, reviewId: uxReviewId },
  });

  // Public rating aggregate for the approved set (one 5-star review).
  await db.course.update({
    where: { id: demoCourseId(uxCourse.slug) },
    data: { ratingAverage: 5, ratingCount: 1 },
  });

  // Pending review: the moderation queue has something to work with.
  await db.courseReview.upsert({
    where: { id: webReviewId },
    update: {
      rating: 4,
      comment: "Solid fundamentals — would love more CSS layout exercises.",
      status: "PENDING",
      moderatedAt: null,
      moderatedById: null,
    },
    create: {
      id: webReviewId,
      userId: student.id,
      courseId: demoCourseId(webCourse.slug),
      rating: 4,
      comment: "Solid fundamentals — would love more CSS layout exercises.",
      status: "PENDING",
    },
  });

  // One in-app notification so the notifications page has content in dev.
  await db.notification.upsert({
    where: { id: `demo-notification-${uxCourse.slug}` },
    update: {
      type: "ENROLLMENT_CONFIRMED",
      params: { courseTitle: uxCourse.title, courseSlug: uxCourse.slug },
      readAt: null,
    },
    create: {
      id: `demo-notification-${uxCourse.slug}`,
      userId: student.id,
      type: "ENROLLMENT_CONFIRMED",
      params: { courseTitle: uxCourse.title, courseSlug: uxCourse.slug },
    },
  });

  console.log(`Seeded demo reviews: 1 approved (${uxCourse.slug}), 1 pending (${webCourse.slug})`);
}

async function main() {
  for (const user of users) {
    const saved = await upsertUser(user);
    console.log(`Seeded ${saved.role.toLowerCase()}: ${saved.email}`);
  }

  await removeStaleDemoRows();
  await seedCategories();
  await seedCatalog();
  await seedQuizzes();
  await seedPlans();
  await seedDemoPurchase();
  await seedDemoReviews();

  if (process.env.NODE_ENV === "production" && ADMIN_PASSWORD === "ChangeMe123!") {
    console.warn(
      "WARNING: default admin password used in production — set ADMIN_PASSWORD to a strong secret.",
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
