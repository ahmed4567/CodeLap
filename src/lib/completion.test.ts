import { describe, expect, it } from "vitest";

import {
  DEFAULT_COMPLETION_RULES,
  evaluateCourseCompletion,
  type CompletionInput,
} from "@/lib/completion";

function makeInput(overrides: Partial<CompletionInput> = {}): CompletionInput {
  return {
    lessons: [
      { id: "l1", isMandatory: true },
      { id: "l2", isMandatory: true },
      { id: "l3", isMandatory: false },
    ],
    completedLessonIds: [],
    quizzes: [],
    ...overrides,
  };
}

describe("course completion rules engine", () => {
  it("completes when all mandatory lessons are done and every quiz passed", () => {
    const evaluation = evaluateCourseCompletion(
      makeInput({
        completedLessonIds: ["l1", "l2", "l3"],
        quizzes: [
          { id: "q1", passingScore: 70, bestScore: 80, passed: true },
          { id: "q2", passingScore: 60, bestScore: 60, passed: true },
        ],
      }),
    );
    expect(evaluation.completed).toBe(true);
    expect(evaluation.unmet).toEqual([]);
    expect(evaluation.mandatoryLessonsPercent).toBe(100);
    expect(evaluation.averageQuizScore).toBe(70);
  });

  it("does not require optional lessons", () => {
    const evaluation = evaluateCourseCompletion(makeInput({ completedLessonIds: ["l1", "l2"] }));
    expect(evaluation.completed).toBe(true);
  });

  it("stays incomplete while a mandatory lesson is missing", () => {
    const evaluation = evaluateCourseCompletion(makeInput({ completedLessonIds: ["l1"] }));
    expect(evaluation.completed).toBe(false);
    expect(evaluation.unmet).toEqual(["lesson:l2"]);
    expect(evaluation.unmetReasons).toEqual(["mandatory_lessons_incomplete"]);
    expect(evaluation.mandatoryLessonsPercent).toBe(50);
  });

  it("stays incomplete while a quiz is unpassed", () => {
    const evaluation = evaluateCourseCompletion(
      makeInput({
        completedLessonIds: ["l1", "l2"],
        quizzes: [
          { id: "q1", passingScore: 70, bestScore: 90, passed: true },
          { id: "q2", passingScore: 70, bestScore: 40, passed: false },
        ],
      }),
    );
    expect(evaluation.completed).toBe(false);
    expect(evaluation.unmet).toEqual(["quiz:q2"]);
    expect(evaluation.unmetReasons).toEqual(["quizzes_not_passed"]);
    expect(evaluation.averageQuizScore).toBe(65);
  });

  it("treats a never-attempted quiz as unpassed", () => {
    const evaluation = evaluateCourseCompletion(
      makeInput({
        completedLessonIds: ["l1", "l2"],
        quizzes: [{ id: "q1", passingScore: 70, bestScore: null, passed: false }],
      }),
    );
    expect(evaluation.completed).toBe(false);
    expect(evaluation.unmet).toEqual(["quiz:q1"]);
    expect(evaluation.averageQuizScore).toBe(0);
  });

  it("supports disabling the mandatory-lesson rule", () => {
    const evaluation = evaluateCourseCompletion(makeInput({ completedLessonIds: [] }), {
      ...DEFAULT_COMPLETION_RULES,
      requireMandatoryLessons: false,
    });
    expect(evaluation.completed).toBe(true);
  });

  it("supports disabling the quiz rule", () => {
    const evaluation = evaluateCourseCompletion(
      makeInput({
        completedLessonIds: ["l1", "l2"],
        quizzes: [{ id: "q1", passingScore: 70, bestScore: 10, passed: false }],
      }),
      { ...DEFAULT_COMPLETION_RULES, requiredQuizzes: "NONE" },
    );
    expect(evaluation.completed).toBe(true);
  });

  it("enforces an optional minimum average quiz score", () => {
    const base = makeInput({
      completedLessonIds: ["l1", "l2"],
      quizzes: [
        { id: "q1", passingScore: 60, bestScore: 100, passed: true },
        { id: "q2", passingScore: 60, bestScore: 70, passed: true },
      ],
    });
    // Average best score = 85.
    expect(
      evaluateCourseCompletion(base, { ...DEFAULT_COMPLETION_RULES, minAverageQuizScore: 90 })
        .completed,
    ).toBe(false);
    expect(
      evaluateCourseCompletion(base, { ...DEFAULT_COMPLETION_RULES, minAverageQuizScore: 80 })
        .completed,
    ).toBe(true);
  });

  it("completes an empty course (no lessons, no quizzes)", () => {
    const evaluation = evaluateCourseCompletion({
      lessons: [],
      completedLessonIds: [],
      quizzes: [],
    });
    expect(evaluation.completed).toBe(true);
    expect(evaluation.mandatoryLessonsPercent).toBe(100);
    expect(evaluation.averageQuizScore).toBeNull();
  });
});
