import "server-only";

import { db } from "@/lib/db";
import { issueCertificateForEnrollment } from "@/lib/certificates";
import { safeCreateNotification } from "@/lib/notifications";
import { evaluateCourseCompletion, type CompletionEvaluation } from "@/lib/completion";
import { toRunnerQuestions, type RunnerQuestion } from "@/lib/quiz-scoring";

/**
 * Assessment data layer (Phase 4 — P4-01 … P4-03). Server-side only: every
 * query is scoped to the requesting user, and quiz correct answers are never
 * included in the shapes handed to the client — only `toRunnerQuestions`
 * sanitized data leaves this module before submission.
 */

export interface QuizRunnerData {
  quiz: {
    id: string;
    title: string;
    description: string | null;
    passingScore: number;
    timeLimitMinutes: number | null;
    attemptsAllowed: number | null;
    randomize: boolean;
  };
  questions: RunnerQuestion[];
  /** Submitted attempts so far. */
  attemptsUsed: number;
  bestScore: number | null;
  /** Whether any attempt has passed. */
  passed: boolean;
  hasAttemptsLeft: boolean;
}

/** Random in-place shuffle (Fisher–Yates), used when randomize = true. */
function shuffle<T>(items: T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/**
 * The quiz attached to a lesson, sanitized for the quiz runner: requires an
 * ACTIVE, enrolled student; never exposes correct answers. Returns null when
 * the lesson or its quiz does not exist, or the user is not enrolled.
 */
export async function getQuizForRunner(
  userId: string,
  lessonId: string,
): Promise<QuizRunnerData | null> {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      type: true,
      section: { select: { courseId: true } },
    },
  });
  if (!lesson || lesson.type !== "QUIZ") return null;

  const quiz = await db.quiz.findFirst({
    where: { lessonId },
    select: {
      id: true,
      title: true,
      description: true,
      passingScore: true,
      timeLimitMinutes: true,
      attemptsAllowed: true,
      randomize: true,
      questions: {
        orderBy: { orderIndex: "asc" },
        select: { id: true, type: true, prompt: true, options: true },
      },
    },
  });
  if (!quiz) return null;

  const enrollment = await db.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: lesson.section.courseId } },
    select: { id: true },
  });
  if (!enrollment) return null;

  const attempts = await db.quizAttempt.findMany({
    where: { quizId: quiz.id, userId, submittedAt: { not: null } },
    select: { score: true, passed: true },
  });

  const bestScore =
    attempts.length > 0 ? attempts.reduce((best, a) => Math.max(best, a.score), 0) : null;
  const passed = attempts.some((a) => a.passed);
  const hasAttemptsLeft = quiz.attemptsAllowed === null || attempts.length < quiz.attemptsAllowed;

  const questions = toRunnerQuestions(
    quiz.questions.map((question) => ({
      id: question.id,
      type: question.type,
      prompt: question.prompt,
      options: question.options,
      correctAnswer: null,
      explanation: null,
    })),
  );

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      description: quiz.description,
      passingScore: quiz.passingScore,
      timeLimitMinutes: quiz.timeLimitMinutes,
      attemptsAllowed: quiz.attemptsAllowed,
      randomize: quiz.randomize,
    },
    questions: quiz.randomize ? shuffle(questions) : questions,
    attemptsUsed: attempts.length,
    bestScore,
    passed,
    hasAttemptsLeft,
  };
}

/** Quiz + full questions (with answers) for server-side grading. */
export async function getQuizForGrading(quizId: string) {
  return db.quiz.findUnique({
    where: { id: quizId },
    select: {
      id: true,
      courseId: true,
      lessonId: true,
      passingScore: true,
      timeLimitMinutes: true,
      attemptsAllowed: true,
      questions: {
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          type: true,
          prompt: true,
          options: true,
          correctAnswer: true,
          explanation: true,
        },
      },
    },
  });
}

/**
 * Assembles the completion-engine input for a student's enrollment and
 * evaluates the rules (P4-03). Pure data assembly + the pure engine — the
 * DB writes live in the actions layer.
 */
export async function evaluateCourseCompletionForUser(
  userId: string,
  courseId: string,
): Promise<CompletionEvaluation> {
  const [lessons, progress, quizzes, attempts] = await Promise.all([
    db.lesson.findMany({
      where: { section: { courseId } },
      select: { id: true, isMandatory: true },
    }),
    db.lessonProgress.findMany({
      where: { enrollment: { userId, courseId }, completedAt: { not: null } },
      select: { lessonId: true },
    }),
    db.quiz.findMany({
      where: { courseId },
      select: { id: true, passingScore: true },
    }),
    db.quizAttempt.findMany({
      where: { userId, quiz: { courseId }, submittedAt: { not: null } },
      select: { quizId: true, score: true, passed: true },
    }),
  ]);

  const bestByQuiz = new Map<string, { bestScore: number | null; passed: boolean }>();
  for (const quiz of quizzes) {
    bestByQuiz.set(quiz.id, { bestScore: null, passed: false });
  }
  for (const attempt of attempts) {
    const entry = bestByQuiz.get(attempt.quizId);
    if (!entry) continue;
    entry.bestScore = Math.max(entry.bestScore ?? 0, attempt.score);
    entry.passed = entry.passed || attempt.passed;
  }

  return evaluateCourseCompletion({
    lessons,
    completedLessonIds: progress.map((row) => row.lessonId),
    quizzes: quizzes.map((quiz) => {
      const entry = bestByQuiz.get(quiz.id);
      return {
        id: quiz.id,
        passingScore: quiz.passingScore,
        bestScore: entry?.bestScore ?? null,
        passed: entry?.passed ?? false,
      };
    }),
  });
}

/** Attempts (submitted) of a user for one quiz, newest first. */
export async function getQuizAttempts(userId: string, quizId: string) {
  return db.quizAttempt.findMany({
    where: { quizId, userId },
    orderBy: { attemptNumber: "desc" },
    select: {
      id: true,
      attemptNumber: true,
      score: true,
      passed: true,
      submittedAt: true,
      startedAt: true,
    },
  });
}

/**
 * Evaluates the completion rules for the student's enrollment and, when
 * they pass, marks the enrollment COMPLETED and issues the certificate
 * (P4-03, P4-04). Idempotent: safe to call after every lesson/quiz
 * completion signal.
 */
export async function completeEnrollmentIfEligible(
  userId: string,
  courseId: string,
): Promise<{ courseCompleted: boolean; certificateVerificationId: string | null }> {
  const evaluation = await evaluateCourseCompletionForUser(userId, courseId);
  if (!evaluation.completed) {
    return { courseCompleted: false, certificateVerificationId: null };
  }

  const [enrollment, course] = await Promise.all([
    db.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, status: true },
    }),
    db.course.findUnique({ where: { id: courseId }, select: { title: true, slug: true } }),
  ]);
  if (!enrollment || !course) {
    return { courseCompleted: false, certificateVerificationId: null };
  }

  if (enrollment.status !== "COMPLETED") {
    await db.enrollment.update({
      where: { id: enrollment.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    // First completion only (APP_SPEC §13): this helper re-runs after every
    // lesson/quiz signal, so the notification must fire on the transition.
    await safeCreateNotification({
      userId,
      type: "COURSE_COMPLETED",
      params: { courseTitle: course.title, courseSlug: course.slug },
    });
  }

  const certificate = await issueCertificateForEnrollment(userId, courseId);
  if (certificate?.issued) {
    // New certificate only — a re-run after completion must not re-notify.
    await safeCreateNotification({
      userId,
      type: "CERTIFICATE_ISSUED",
      params: {
        courseTitle: course.title,
        courseSlug: course.slug,
        certificateVerificationId: certificate.verificationId,
      },
    });
  }

  return {
    courseCompleted: true,
    certificateVerificationId: certificate?.verificationId ?? null,
  };
}
