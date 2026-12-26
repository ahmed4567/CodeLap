import { describe, expect, it } from "vitest";

import {
  demoCategories,
  demoCourseEstimatedMinutes,
  demoCourses,
  demoCourseId,
  demoLessonId,
  demoQuestionId,
  demoQuizId,
  demoResourceId,
  demoSectionId,
} from "@/lib/demo-catalog";

describe("demo categories", () => {
  it("has unique slugs", () => {
    const slugs = demoCategories.map((category) => category.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("has contiguous unique orderIndex starting at 0", () => {
    const orders = demoCategories.map((category) => category.orderIndex);
    expect(orders).toEqual(demoCategories.map((_, index) => index));
  });
});

describe("demo courses", () => {
  it("has unique slugs", () => {
    const slugs = demoCourses.map((course) => course.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("references existing category slugs only", () => {
    const categorySlugs = new Set(demoCategories.map((category) => category.slug));
    for (const course of demoCourses) {
      expect(categorySlugs.has(course.categorySlug)).toBe(true);
    }
  });

  it("is published for a browsable catalog", () => {
    for (const course of demoCourses) {
      expect(course.status).toBe("PUBLISHED");
    }
  });

  it("has at least one section with at least one lesson", () => {
    for (const course of demoCourses) {
      expect(course.sections.length).toBeGreaterThan(0);
      for (const section of course.sections) {
        expect(section.lessons.length).toBeGreaterThan(0);
      }
    }
  });

  it("orders sections contiguously starting at 1 within each course", () => {
    for (const course of demoCourses) {
      const orders = course.sections.map((section) => section.order);
      expect(orders).toEqual(course.sections.map((_, index) => index + 1));
    }
  });

  it("orders lessons contiguously starting at 1 within each section", () => {
    for (const course of demoCourses) {
      for (const section of course.sections) {
        const orders = section.lessons.map((lesson) => lesson.order);
        expect(orders).toEqual(section.lessons.map((_, index) => index + 1));
      }
    }
  });

  it("keeps lesson content coherent with the lesson type", () => {
    for (const course of demoCourses) {
      for (const section of course.sections) {
        for (const lesson of section.lessons) {
          expect(lesson.durationMinutes).toBeGreaterThan(0);

          if (lesson.type === "VIDEO") {
            expect(lesson.videoUrl).toBeDefined();
            expect(lesson.videoUrl).toMatch(/^https:\/\//);
          } else if (lesson.type === "TEXT") {
            expect(lesson.content).toBeDefined();
          } else if (lesson.type === "EXTERNAL") {
            expect(lesson.externalUrl).toMatch(/^https:\/\//);
          } else if (lesson.type === "RESOURCE") {
            expect((lesson.resources ?? []).length).toBeGreaterThan(0);
          } else if (lesson.type === "QUIZ") {
            expect(lesson.quiz).toBeDefined();
            expect((lesson.quiz?.questions ?? []).length).toBeGreaterThan(0);
          } else {
            expect.unreachable(`unexpected demo lesson type: ${lesson.type}`);
          }
        }
      }
    }
  });

  it("gives every resource a title and an https url", () => {
    for (const course of demoCourses) {
      for (const section of course.sections) {
        for (const lesson of section.lessons) {
          for (const resource of lesson.resources ?? []) {
            expect(resource.title.length).toBeGreaterThan(0);
            expect(resource.url).toMatch(/^https:\/\//);
            expect(["DOWNLOAD", "LINK"]).toContain(resource.kind);
          }
        }
      }
    }
  });

  it("follows the pricing model rules", () => {
    for (const course of demoCourses) {
      if (course.pricingModel === "FREE") {
        expect(course.price).toBeUndefined();
        expect(course.currency).toBeUndefined();
      } else if (course.pricingModel === "PREMIUM") {
        expect(course.price).toBeGreaterThan(0);
        expect(course.currency).toBeDefined();
      } else if (course.pricingModel === "SUBSCRIPTION") {
        expect(course.price).toBeUndefined();
      }
    }
  });

  it("spans multiple pricing models, levels, and languages", () => {
    const models = new Set(demoCourses.map((course) => course.pricingModel));
    expect(models).toContain("FREE");
    expect(models).toContain("PREMIUM");
    expect(models).toContain("SUBSCRIPTION");

    const languages = new Set(demoCourses.map((course) => course.language));
    expect(languages).toEqual(new Set(["en", "ar"]));
  });

  it("derives a positive estimated duration from lesson durations", () => {
    for (const course of demoCourses) {
      const total = demoCourseEstimatedMinutes(course);
      expect(total).toBeGreaterThan(0);
      const sum = course.sections
        .flatMap((section) => section.lessons)
        .reduce((acc, lesson) => acc + lesson.durationMinutes, 0);
      expect(total).toBe(sum);
    }
  });

  it("has at least one preview lesson per course", () => {
    for (const course of demoCourses) {
      const previews = course.sections
        .flatMap((section) => section.lessons)
        .filter((lesson) => lesson.isPreview);
      expect(previews.length).toBeGreaterThan(0);
    }
  });

  it("declares objectives and prerequisites for the details page", () => {
    for (const course of demoCourses) {
      expect(course.objectives?.length ?? 0).toBeGreaterThan(0);
      expect(course.prerequisites?.length ?? 0).toBeGreaterThan(0);
      for (const objective of course.objectives ?? []) {
        expect(objective.trim().length).toBeGreaterThan(3);
      }
      for (const prerequisite of course.prerequisites ?? []) {
        expect(prerequisite.trim().length).toBeGreaterThan(3);
      }
    }
  });
});

describe("demo quizzes", () => {
  const quizLessons = demoCourses.flatMap((course) =>
    course.sections
      .flatMap((section) => section.lessons)
      .filter((lesson) => lesson.type === "QUIZ"),
  );

  it("gives every course a final quiz lesson", () => {
    expect(quizLessons.length).toBe(demoCourses.length);
    for (const course of demoCourses) {
      const hasQuiz = course.sections.some((section) =>
        section.lessons.some((lesson) => lesson.type === "QUIZ"),
      );
      expect(hasQuiz).toBe(true);
    }
  });

  it("keeps question content coherent with the question type", () => {
    for (const lesson of quizLessons) {
      for (const question of lesson.quiz?.questions ?? []) {
        expect(question.prompt.trim().length).toBeGreaterThan(0);

        if (question.type === "MULTIPLE_CHOICE") {
          expect((question.options ?? []).length).toBeGreaterThanOrEqual(2);
          expect(Number.isInteger(question.correctAnswer)).toBe(true);
          expect((question.correctAnswer as number) >= 0).toBe(true);
          expect(
            (question.correctAnswer as number) < (question.options ?? []).length,
          ).toBe(true);
        } else if (question.type === "TRUE_FALSE") {
          expect(typeof question.correctAnswer).toBe("boolean");
        } else if (question.type === "MULTI_SELECT") {
          expect((question.options ?? []).length).toBeGreaterThanOrEqual(2);
          expect(Array.isArray(question.correctAnswer)).toBe(true);
          const answers = question.correctAnswer as number[];
          expect(new Set(answers).size).toBe(answers.length);
          for (const answer of answers) {
            expect(answer).toBeGreaterThanOrEqual(0);
            expect(answer).toBeLessThan((question.options ?? []).length);
          }
        } else if (question.type === "SHORT_ANSWER") {
          expect(Array.isArray(question.correctAnswer)).toBe(true);
          expect((question.correctAnswer as string[]).length).toBeGreaterThan(0);
          for (const accepted of question.correctAnswer as string[]) {
            expect(accepted.trim().length).toBeGreaterThan(0);
          }
        } else {
          expect.unreachable(`unexpected question type: ${question.type}`);
        }
      }
    }
  });

  it("keeps quiz configuration inside valid ranges", () => {
    for (const lesson of quizLessons) {
      const quiz = lesson.quiz;
      if (!quiz) continue;
      expect(quiz.passingScore).toBeGreaterThanOrEqual(1);
      expect(quiz.passingScore).toBeLessThanOrEqual(100);
      if (quiz.timeLimitMinutes !== undefined) {
        expect(quiz.timeLimitMinutes).toBeGreaterThan(0);
      }
      if (quiz.attemptsAllowed !== undefined) {
        expect(quiz.attemptsAllowed).toBeGreaterThan(0);
      }
    }
  });

  it("spans all four question types across the catalog", () => {
    const types = new Set(
      quizLessons.flatMap((lesson) =>
        (lesson.quiz?.questions ?? []).map((question) => question.type),
      ),
    );
    expect(types).toEqual(
      new Set(["MULTIPLE_CHOICE", "TRUE_FALSE", "MULTI_SELECT", "SHORT_ANSWER"]),
    );
  });

  it("builds deterministic quiz and question ids", () => {
    expect(demoQuizId("web-development")).toBe("demo-quiz-web-development");
    expect(demoQuestionId("web-development", 2)).toBe("demo-quiz-web-development-q2");
  });
});

describe("demo id helpers", () => {
  it("builds deterministic ids from slugs and orders", () => {
    expect(demoCourseId("web-development")).toBe("demo-course-web-development");
    expect(demoSectionId("web-development", 2)).toBe("demo-web-development-s2");
    expect(demoLessonId("web-development", 2, 3)).toBe("demo-web-development-s2-l3");
    expect(demoResourceId("web-development", 2, 3, 1)).toBe("demo-web-development-s2-l3-r1");
  });

  it("produces unique ids across the whole catalog", () => {
    const ids = [
      ...demoCourses.map((course) => demoCourseId(course.slug)),
      ...demoCourses.flatMap((course) =>
        course.sections.map((section) => demoSectionId(course.slug, section.order)),
      ),
      ...demoCourses.flatMap((course) =>
        course.sections.flatMap((section) =>
          section.lessons.map((lesson) => demoLessonId(course.slug, section.order, lesson.order)),
        ),
      ),
      ...demoCourses.map((course) => demoQuizId(course.slug)),
      ...demoCourses.flatMap((course) =>
        course.sections.flatMap((section) =>
          section.lessons
            .filter((lesson) => lesson.type === "QUIZ")
            .flatMap((lesson) =>
              (lesson.quiz?.questions ?? []).map((_, index) =>
                demoQuestionId(course.slug, index + 1),
              ),
            ),
        ),
      ),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });
});
