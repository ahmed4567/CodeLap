/**
 * Quiz grading engine (P4-01). Pure functions only: given quiz questions and
 * a student's submitted answers, produce the score and per-question results.
 *
 * The correct answers NEVER leave the server before submission: the runner
 * client only receives the sanitized question shape (see `assessments.ts`),
 * and grading always happens server-side against these types.
 */

export type QuestionType = "MULTIPLE_CHOICE" | "TRUE_FALSE" | "MULTI_SELECT" | "SHORT_ANSWER";

/** What the student picks/types per question, keyed by question id. */
export type StudentAnswer = number | boolean | number[] | string | undefined;

export interface GradeableQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  /** string[] for MULTIPLE_CHOICE / MULTI_SELECT; null/undefined otherwise. */
  options: unknown;
  /** Correct answer payload, typed per question type (mirrors the questions table). */
  correctAnswer: unknown;
  explanation?: string | null;
}

export interface QuestionResult {
  questionId: string;
  type: QuestionType;
  prompt: string;
  correct: boolean;
  /** The student's submitted answer, as persisted in the attempt row. */
  chosenAnswer: StudentAnswer;
  /** The correct answer, only included after grading (results screen). */
  correctAnswer: StudentAnswer;
  explanation: string | null;
}

export interface QuizScore {
  /** Percent of correctly answered questions, rounded to an integer. */
  scorePercent: number;
  correctCount: number;
  total: number;
  passed: boolean;
  results: QuestionResult[];
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? (value.filter((v) => typeof v === "string") as string[]) : [];
}

function asNumberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? (value.filter((v) => typeof v === "number" && Number.isInteger(v)) as number[])
    : [];
}

/** Case-insensitive, whitespace-tolerant short answer comparison. */
function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isCorrect(question: GradeableQuestion, answer: StudentAnswer): boolean {
  switch (question.type) {
    case "MULTIPLE_CHOICE":
      return (
        typeof question.correctAnswer === "number" &&
        typeof answer === "number" &&
        answer === question.correctAnswer
      );

    case "TRUE_FALSE":
      return (
        typeof question.correctAnswer === "boolean" &&
        typeof answer === "boolean" &&
        answer === question.correctAnswer
      );

    case "MULTI_SELECT": {
      const correct = asNumberArray(question.correctAnswer).slice().sort((a, b) => a - b);
      const chosen = asNumberArray(answer).slice().sort((a, b) => a - b);
      if (correct.length === 0 || chosen.length === 0) return false;
      // Exact set equality: every correct index chosen, nothing extra.
      return correct.length === chosen.length && correct.every((value, i) => value === chosen[i]);
    }

    case "SHORT_ANSWER": {
      const accepted = asStringArray(question.correctAnswer);
      if (accepted.length === 0 || typeof answer !== "string") return false;
      const normalized = normalizeAnswer(answer);
      return accepted.some((candidate) => normalizeAnswer(candidate) === normalized);
    }

    default:
      return false;
  }
}

/**
 * Grades a quiz attempt: every question counts equally; the score is the
 * share of correctly answered questions in percent. `passingScore` is the
 * quiz's configured threshold in percent (0–100).
 */
export function gradeQuizAttempt(
  questions: GradeableQuestion[],
  answers: Record<string, StudentAnswer>,
  passingScore: number,
): QuizScore {
  const total = questions.length;
  const results: QuestionResult[] = questions.map((question) => {
    const chosenAnswer: StudentAnswer = answers[question.id];
    return {
      questionId: question.id,
      type: question.type,
      prompt: question.prompt,
      correct: isCorrect(question, chosenAnswer),
      chosenAnswer,
      correctAnswer:
        question.type === "MULTI_SELECT"
          ? asNumberArray(question.correctAnswer)
          : (question.correctAnswer as StudentAnswer),
      explanation: question.explanation ?? null,
    };
  });

  const correctCount = results.filter((result) => result.correct).length;
  const scorePercent = total > 0 ? Math.round((correctCount / total) * 100) : 0;

  return {
    scorePercent,
    correctCount,
    total,
    passed: scorePercent >= passingScore,
    results,
  };
}

/** The sanitized question shape sent to the quiz runner (no answers). */
export interface RunnerQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[] | null;
}

export function toRunnerQuestions(questions: GradeableQuestion[]): RunnerQuestion[] {
  return questions.map((question) => ({
    id: question.id,
    type: question.type,
    prompt: question.prompt,
    options: asStringArray(question.options).length > 0 ? asStringArray(question.options) : null,
  }));
}
