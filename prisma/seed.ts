import "dotenv/config";

import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";
import {
  demoCategories,
  demoCourseEstimatedMinutes,
  demoCourseId,
  demoCourses,
  demoLessonId,
  demoResourceId,
  demoSectionId,
} from "../src/lib/demo-catalog";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@codelap.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "ChangeMe123!";
const STUDENT_EMAIL = process.env.STUDENT_EMAIL ?? "student@codelap.local";
const STUDENT_PASSWORD = process.env.STUDENT_PASSWORD ?? "Learn456!";

const BCRYPT_ROUNDS = 12;

interface SeedUser {
  email: string;
  name: string;
  role: "ADMIN" | "STUDENT";
  password: string;
}

const users: SeedUser[] = [
  { email: ADMIN_EMAIL, name: "Platform Admin", role: "ADMIN", password: ADMIN_PASSWORD },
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
    removedCourses.count + removedSections.count + removedLessons.count + removedResources.count;
  if (removed > 0) {
    console.log(
      `Removed ${removed} stale demo catalog rows ` +
        `(${removedCourses.count} courses, ${removedSections.count} sections, ` +
        `${removedLessons.count} lessons, ${removedResources.count} resources)`,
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
      title: course.title,
      slug: course.slug,
      objectives: course.objectives ?? [],
      prerequisites: course.prerequisites ?? [],
      shortDescription: course.shortDescription,
      description: course.description,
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

async function main() {
  for (const user of users) {
    const saved = await upsertUser(user);
    console.log(`Seeded ${saved.role.toLowerCase()}: ${saved.email}`);
  }

  await removeStaleDemoRows();
  await seedCategories();
  await seedCatalog();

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
