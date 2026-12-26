"use server";

import { headers } from "next/headers";

import { completeEnrollmentIfEligible, getQuizForGrading } from "@/lib/assessments";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import { logger } from "@/lib/logger";
import { gradeQuizAttempt, type QuizScore, type StudentAnswer } from "@/lib/quiz-scoring";
import { checkRateLimit } from "@/lib/rate-limit";

export type StartAttemptResult =
  | {
      ok: true;
      attemptId: string;
      startedAt: string;
      timeLimitMinutes: number | null;
    }
  | {
      ok: false;
      error: "unauthenticated" | "not_found" | "not_enrolled" | "no_attempts_left" | "rate_limited";
    };

export type SubmitAttemptResult =
  | {
      ok: true;
      scorePercent: number;
      correctCount: number;
      total: number;
      passed: boolean;
      timeExpired: boolean;
      results: {
        questionId: string;
        type: "MULTIPLE_CHOICE" | "TRUE_FALSE" | "MULTI_SELECT" | "SHORT_ANSWER";
        prompt: string;
        correct: boolean;
        chosenAnswer: StudentAnswer;
        correctAnswer: StudentAnswer;
        explanation: string | null;
      }[];
      attemptsLeft: number | null;
      courseCompleted: boolean;
      certificateVerificationId: string | null;
    }
  | {
      ok: false;
      error:
        | "unauthenticated"
        | "not_found"
        | "invalid"
        | "not_enrolled"
        | "already_submitted"
        | "rate_limited";
    };

/** Server-side accepted answer shape, validated shallowly per question type. */
type AnswerMap = Record<string, StudentAnswer>;

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

function parseAnswers(input: unknown): AnswerMap | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const answers: AnswerMap = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) return null;
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
      answers[key] = value;
    } else if (Array.isArray(value) && value.every((v) => typeof v === "number")) {
      answers[key] = value as number[];
    } else {
      return null;
    }
  }
  return answers;
}

/**
 * Starts a quiz attempt (P4-02): requires an authenticated, enrolled
 * student; enforces the attempts limit server-side; records startedAt so
 * the time limit is enforced at submission time, not trusted from the
 * client.
 */
export async function startQuizAttemptAction(lessonId: unknown): Promise<StartAttemptResult> {
  if (typeof lessonId !== "string" || lessonId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("quiz", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const quiz = await db.quiz.findFirst({
    where: { lessonId },
    select: {
      id: true,
      attemptsAllowed: true,
      timeLimitMinutes: true,
      lesson: { select: { type: true, section: { select: { courseId: true } } } },
    },
  });
  const lesson = quiz?.lesson ?? null;
  if (!quiz || !lesson || lesson.type !== "QUIZ") {
    return { ok: false, error: "not_found" };
  }

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: lesson.section.courseId } },
    select: { id: true },
  });
  if (!enrollment) return { ok: false, error: "not_enrolled" };

  const submitted = await db.quizAttempt.count({
    where: { quizId: quiz.id, userId: user.id, submittedAt: { not: null } },
  });
  if (quiz.attemptsAllowed !== null && submitted >= quiz.attemptsAllowed) {
    return { ok: false, error: "no_attempts_left" };
  }

  const latest = await db.quizAttempt.findFirst({
    where: { quizId: quiz.id, userId: user.id },
    orderBy: { attemptNumber: "desc" },
    select: { attemptNumber: true },
  });

  const startedAt = new Date();
  const attempt = await db.quizAttempt.create({
    data: {
      quizId: quiz.id,
      userId: user.id,
      attemptNumber: (latest?.attemptNumber ?? 0) + 1,
      score: 0,
      passed: false,
      startedAt,
    },
    select: { id: true },
  });

  return {
    ok: true,
    attemptId: attempt.id,
    startedAt: startedAt.toISOString(),
    timeLimitMinutes: quiz.timeLimitMinutes,
  };
}

/** How long a started attempt may run: limit plus a small network grace. */
const TIME_LIMIT_GRACE_MS = 30 * 1000;

/**
 * Submits a quiz attempt (P4-01, P4-02): server-side grading only. Expired
 * attempts are recorded as zero-score submissions; passing attempts mark
 * the quiz lesson complete and re-evaluate course completion, issuing the
 * certificate when the rules pass.
 */
export async function submitQuizAttemptAction(
  attemptId: unknown,
  answers: unknown,
): Promise<SubmitAttemptResult> {
  if (typeof attemptId !== "string" || attemptId.length === 0) {
    return { ok: false, error: "invalid" };
  }
  const parsedAnswers = parseAnswers(answers);
  if (!parsedAnswers) return { ok: false, error: "invalid" };

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("quiz", `user:${user.id}:${await clientIdentifier()}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const attempt = await db.quizAttempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      quizId: true,
      userId: true,
      startedAt: true,
      submittedAt: true,
    },
  });
  if (!attempt || attempt.userId !== user.id) return { ok: false, error: "not_found" };
  if (attempt.submittedAt !== null) return { ok: false, error: "already_submitted" };

  const quiz = await getQuizForGrading(attempt.quizId);
  if (!quiz) return { ok: false, error: "not_found" };

  const now = new Date();
  const elapsedMs = now.getTime() - attempt.startedAt.getTime();
  const expired =
    quiz.timeLimitMinutes !== null &&
    elapsedMs > quiz.timeLimitMinutes * 60 * 1000 + TIME_LIMIT_GRACE_MS;

  const score: QuizScore = expired
    ? {
        scorePercent: 0,
        correctCount: 0,
        total: quiz.questions.length,
        passed: false,
        results: [],
      }
    : gradeQuizAttempt(
        quiz.questions.map((question) => ({
          id: question.id,
          type: question.type,
          prompt: question.prompt,
          options: question.options,
          correctAnswer: question.correctAnswer,
          explanation: question.explanation,
        })),
        parsedAnswers,
        quiz.passingScore,
      );

  await db.quizAttempt.update({
    where: { id: attempt.id },
    data: {
      score: score.scorePercent,
      passed: score.passed,
      answers: parsedAnswers,
      submittedAt: now,
    },
  });

  // Passing the quiz completes its lesson (quiz lessons never complete by hand).
  if (score.passed && quiz.lessonId) {
    const enrollment = await db.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: quiz.courseId } },
      select: { id: true },
    });
    if (enrollment) {
      await db.lessonProgress.upsert({
        where: {
          enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId: quiz.lessonId },
        },
        update: { completedAt: now },
        create: { enrollmentId: enrollment.id, lessonId: quiz.lessonId, completedAt: now },
      });
    }
  }

  const completion = score.passed
    ? await completeEnrollmentIfEligible(user.id, quiz.courseId)
    : { courseCompleted: false, certificateVerificationId: null };

  const submittedCount = await db.quizAttempt.count({
    where: { quizId: attempt.quizId, userId: user.id, submittedAt: { not: null } },
  });
  const attemptsLeft =
    quiz.attemptsAllowed === null || quiz.attemptsAllowed === undefined
      ? null
      : Math.max(0, quiz.attemptsAllowed - submittedCount);

  logger.info("Quiz attempt submitted", {
    userId: user.id,
    quizId: attempt.quizId,
    score: score.scorePercent,
    passed: score.passed,
    expired,
  });

  return {
    ok: true,
    scorePercent: score.scorePercent,
    correctCount: score.correctCount,
    total: score.total,
    passed: score.passed,
    timeExpired: expired,
    results: score.results.map((result) => ({
      questionId: result.questionId,
      type: result.type,
      prompt: result.prompt,
      correct: result.correct,
      chosenAnswer: result.chosenAnswer,
      correctAnswer: result.correctAnswer,
      explanation: result.explanation,
    })),
    attemptsLeft,
    courseCompleted: completion.courseCompleted,
    certificateVerificationId: completion.certificateVerificationId,
  };
}
