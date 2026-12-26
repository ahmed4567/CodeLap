/**
 * Course completion rules engine (P4-03). Pure, unit-tested logic — evaluated
 * server-side only, never from the client.
 *
 * The engine inputs are gathered per (userId, courseId) by `assessments.ts`:
 * the course's lessons, the student's completed lesson ids, and the quizzes
 * with their best passed/scored attempts. See DEFAULT_COMPLETION_RULES for
 * the rules applied to every course today; per-course configuration arrives
 * with the Phase 6 admin course management.
 */

export interface CompletionInput {
  /** All lessons of the course with their mandatory flags. */
  lessons: { id: string; isMandatory: boolean }[];
  /** Lesson ids the student has completed (progress rows with completedAt). */
  completedLessonIds: string[];
  /** All quizzes of the course. */
  quizzes: {
    id: string;
    /** The quiz's passing threshold in percent. */
    passingScore: number;
    /** The student's best score in percent, or null when never attempted. */
    bestScore: number | null;
    /** Whether any attempt passed. */
    passed: boolean;
  }[];
}

export interface CompletionRules {
  /** All mandatory lessons must be completed. */
  requireMandatoryLessons: boolean;
  /** "ALL": every quiz in the course must be passed. */
  requiredQuizzes: "ALL" | "NONE";
  /**
   * Optional overall floor: the average of the best score per quiz must
   * reach this percent. Null disables the rule.
   */
  minAverageQuizScore: number | null;
}

export const DEFAULT_COMPLETION_RULES: CompletionRules = {
  requireMandatoryLessons: true,
  requiredQuizzes: "ALL",
  minAverageQuizScore: null,
};

export interface CompletionEvaluation {
  completed: boolean;
  /** Machine-readable ids of the unmet requirements (empty when completed). */
  unmet: string[];
  /** Human-readable summary keys for logging/diagnostics. */
  unmetReasons: (
    | "mandatory_lessons_incomplete"
    | "quizzes_not_passed"
    | "average_quiz_score_too_low"
  )[];
  /** Share of mandatory lessons completed, in percent. */
  mandatoryLessonsPercent: number;
  /** Average best score across quizzes, in percent (null with no quizzes). */
  averageQuizScore: number | null;
}

export function evaluateCourseCompletion(
  input: CompletionInput,
  rules: CompletionRules = DEFAULT_COMPLETION_RULES,
): CompletionEvaluation {
  const unmet: string[] = [];
  const unmetReasons: CompletionEvaluation["unmetReasons"] = [];

  const mandatory = input.lessons.filter((lesson) => lesson.isMandatory);
  const completedSet = new Set(input.completedLessonIds);
  const mandatoryDone = mandatory.filter((lesson) => completedSet.has(lesson.id));
  const mandatoryLessonsPercent =
    mandatory.length > 0 ? Math.round((mandatoryDone.length / mandatory.length) * 100) : 100;

  if (rules.requireMandatoryLessons) {
    const missing = mandatory.filter((lesson) => !completedSet.has(lesson.id));
    if (missing.length > 0) {
      unmet.push(...missing.map((lesson) => `lesson:${lesson.id}`));
      unmetReasons.push("mandatory_lessons_incomplete");
    }
  }

  if (rules.requiredQuizzes === "ALL") {
    const notPassed = input.quizzes.filter((quiz) => !quiz.passed);
    if (notPassed.length > 0) {
      unmet.push(...notPassed.map((quiz) => `quiz:${quiz.id}`));
      unmetReasons.push("quizzes_not_passed");
    }
  }

  const averageQuizScore =
    input.quizzes.length > 0
      ? Math.round(
          input.quizzes.reduce((sum, quiz) => sum + (quiz.bestScore ?? 0), 0) /
            input.quizzes.length,
        )
      : null;

  if (
    rules.minAverageQuizScore !== null &&
    averageQuizScore !== null &&
    averageQuizScore < rules.minAverageQuizScore
  ) {
    unmet.push(`averageQuizScore:${averageQuizScore}`);
    unmetReasons.push("average_quiz_score_too_low");
  }

  return {
    completed: unmet.length === 0,
    unmet,
    unmetReasons,
    mandatoryLessonsPercent,
    averageQuizScore,
  };
}
