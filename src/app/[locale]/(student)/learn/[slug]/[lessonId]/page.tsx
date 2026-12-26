import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { getSessionUser } from "@/lib/guards";
import { getLessonContext } from "@/lib/learning";
import { getQuizForRunner } from "@/lib/assessments";
import { LessonPlayer } from "@/components/student/lesson-player";
import { LessonSidebar } from "@/components/student/lesson-sidebar";
import { QuizRunner } from "@/components/student/quiz-runner";

interface PlayerPageProps {
  params: Promise<{ locale: string; slug: string; lessonId: string }>;
}

export async function generateMetadata({
  params,
}: Pick<PlayerPageProps, "params">): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "Student" });
  return { title: `${t("playerTitle")} — ${slug} — CodeLap` };
}

/**
 * Course player (P3-02): authorized students only — the data layer returns
 * null unless the user is enrolled in the course, so guests and
 * non-enrolled users get a 404, never lesson content. QUIZ lessons render
 * the quiz runner instead of the content player (P4-02).
 */
export default async function PlayerPage({ params }: PlayerPageProps) {
  const { locale, slug, lessonId } = await params;
  setRequestLocale(locale);

  const user = await getSessionUser();
  const context = user ? await getLessonContext(user.id, slug, lessonId) : null;
  if (!context) notFound();

  const { course, lesson, prevLessonId, nextLessonId, progress, bookmark, notes, progressMap } =
    context;

  let quizData = null;
  if (lesson.type === "QUIZ" && user) {
    quizData = await getQuizForRunner(user.id, lesson.id);
    if (!quizData) notFound();
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="sr-only">{course.title}</h1>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {quizData ? (
          <QuizRunner
            courseSlug={course.slug}
            lessonId={lesson.id}
            quizTitle={quizData.quiz.title}
            quizDescription={quizData.quiz.description}
            passingScore={quizData.quiz.passingScore}
            timeLimitMinutes={quizData.quiz.timeLimitMinutes}
            attemptsAllowed={quizData.quiz.attemptsAllowed}
            questions={quizData.questions}
            attemptsUsed={quizData.attemptsUsed}
            bestScore={quizData.bestScore}
            passed={quizData.passed}
            hasAttemptsLeft={quizData.hasAttemptsLeft}
            prevLessonId={prevLessonId}
            nextLessonId={nextLessonId}
          />
        ) : (
          <LessonPlayer
            courseSlug={course.slug}
            courseTitle={course.title}
            lesson={lesson}
            prevLessonId={prevLessonId}
            nextLessonId={nextLessonId}
            completedAt={progress?.completedAt ?? null}
            videoPositionSeconds={progress?.videoPositionSeconds ?? 0}
            bookmarked={Boolean(bookmark)}
            notes={notes}
            locale={locale}
          />
        )}
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <LessonSidebar
            courseSlug={course.slug}
            title={course.title}
            sections={course.sections}
            currentLessonId={lesson.id}
            progressMap={progressMap}
            locale={locale}
          />
        </aside>
      </div>
    </main>
  );
}
