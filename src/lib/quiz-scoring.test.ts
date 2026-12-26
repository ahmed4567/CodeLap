import { describe, expect, it } from "vitest";

import {
  gradeQuizAttempt,
  toRunnerQuestions,
  type GradeableQuestion,
  type StudentAnswer,
} from "@/lib/quiz-scoring";

const quiz: GradeableQuestion[] = [
  {
    id: "q1",
    type: "MULTIPLE_CHOICE",
    prompt: "Pick one",
    options: ["a", "b", "c"],
    correctAnswer: 1,
    explanation: "b is correct",
  },
  {
    id: "q2",
    type: "TRUE_FALSE",
    prompt: "Yes or no",
    options: null,
    correctAnswer: true,
    explanation: "it is true",
  },
  {
    id: "q3",
    type: "MULTI_SELECT",
    prompt: "Pick all",
    options: ["x", "y", "z"],
    correctAnswer: [0, 2],
  },
  {
    id: "q4",
    type: "SHORT_ANSWER",
    prompt: "Type it",
    options: null,
    correctAnswer: ["padding", "the padding property"],
  },
];

function grade(answers: Record<string, StudentAnswer>, passingScore = 70) {
  return gradeQuizAttempt(quiz, answers, passingScore);
}

describe("quiz scoring", () => {
  it("scores a perfect attempt as 100 and passed", () => {
    const result = grade({ q1: 1, q2: true, q3: [0, 2], q4: "padding" });
    expect(result.scorePercent).toBe(100);
    expect(result.correctCount).toBe(4);
    expect(result.total).toBe(4);
    expect(result.passed).toBe(true);
  });

  it("scores a fully wrong attempt as 0 and not passed", () => {
    const result = grade({ q1: 0, q2: false, q3: [1], q4: "margin" });
    expect(result.scorePercent).toBe(0);
    expect(result.passed).toBe(false);
    expect(result.results.every((r) => !r.correct)).toBe(true);
  });

  it("counts partial correctness and applies the passing threshold", () => {
    // 3 of 4 correct = 75%: passes at 70, fails at 80.
    const answers = { q1: 1, q2: true, q3: [0, 2], q4: "margin" };
    expect(grade(answers, 70).passed).toBe(true);
    expect(grade(answers, 80).passed).toBe(false);
    expect(grade(answers, 70).scorePercent).toBe(75);
  });

  it("treats unanswered and invalid-typed answers as wrong", () => {
    const result = grade({ q1: "1", q2: "true", q3: undefined, q4: 42 });
    expect(result.scorePercent).toBe(0);
    for (const r of result.results) {
      expect(r.correct).toBe(false);
    }
  });

  it("rejects multi-select answers with a superset of the correct indexes", () => {
    const result = grade({ q1: 1, q2: true, q3: [0, 1, 2], q4: "padding" });
    // Only the exact set [0, 2] counts.
    const multi = result.results.find((r) => r.questionId === "q3")!;
    expect(multi.correct).toBe(false);
    expect(result.scorePercent).toBe(75);
  });

  it("rejects multi-select answers with a subset of the correct indexes", () => {
    const result = grade({ q1: 1, q2: true, q3: [0], q4: "padding" });
    expect(result.results.find((r) => r.questionId === "q3")!.correct).toBe(false);
  });

  it("matches short answers case-insensitively with surrounding whitespace", () => {
    const result = grade({ q1: 1, q2: true, q3: [0, 2], q4: "  The PADDING   Property " });
    expect(result.results.find((r) => r.questionId === "q4")!.correct).toBe(true);
    expect(result.scorePercent).toBe(100);
  });

  it("does not match short answers that differ in content", () => {
    const result = grade({ q1: 1, q2: true, q3: [0, 2], q4: "padding-x" });
    expect(result.results.find((r) => r.questionId === "q4")!.correct).toBe(false);
  });

  it("carries prompts, explanations, and both answers into the results", () => {
    const result = grade({ q1: 0, q2: true, q3: [0, 2], q4: "padding" });
    const q1 = result.results.find((r) => r.questionId === "q1")!;
    expect(q1.prompt).toBe("Pick one");
    expect(q1.explanation).toBe("b is correct");
    expect(q1.chosenAnswer).toBe(0);
    expect(q1.correctAnswer).toBe(1);
  });

  it("scores an empty quiz as 0 without crashing", () => {
    const result = gradeQuizAttempt([], {}, 70);
    expect(result.total).toBe(0);
    expect(result.scorePercent).toBe(0);
    expect(result.passed).toBe(false);
  });
});

describe("runner question sanitization", () => {
  it("strips correct answers and keeps only id, type, prompt, options", () => {
    const runner = toRunnerQuestions(quiz);
    for (const question of runner) {
      expect(Object.keys(question).sort()).toEqual(["id", "options", "prompt", "type"]);
      expect((question as unknown as Record<string, unknown>).correctAnswer).toBeUndefined();
      expect((question as unknown as Record<string, unknown>).explanation).toBeUndefined();
    }
    expect(runner.find((q) => q.id === "q1")!.options).toEqual(["a", "b", "c"]);
    expect(runner.find((q) => q.id === "q2")!.options).toBeNull();
  });
});
