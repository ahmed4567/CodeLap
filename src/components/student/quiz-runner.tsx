"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle, Award, CheckCircle2, Clock3, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startQuizAttemptAction, submitQuizAttemptAction } from "@/actions/quiz";
import type { RunnerQuestion, StudentAnswer } from "@/lib/quiz-scoring";
import { Link } from "@/i18n/navigation";

export interface QuizRunnerProps {
  courseSlug: string;
  lessonId: string;
  quizTitle: string;
  quizDescription: string | null;
  passingScore: number;
  timeLimitMinutes: number | null;
  attemptsAllowed: number | null;
  questions: RunnerQuestion[];
  attemptsUsed: number;
  bestScore: number | null;
  passed: boolean;
  hasAttemptsLeft: boolean;
  prevLessonId: string | null;
  nextLessonId: string | null;
}

type SubmitOk = Extract<Awaited<ReturnType<typeof submitQuizAttemptAction>>, { ok: true }>;

/**
 * Quiz runner (P4-02): renders the sanitized question set, keeps the time
 * limit countdown, submits to the server action for grading, and shows the
 * results with explanations and retry rules. All rules — attempts limits,
 * time limit, scoring, completion — are enforced server-side; this
 * component only renders state and dispatches.
 */
export function QuizRunner({
  courseSlug,
  lessonId,
  quizTitle,
  quizDescription,
  passingScore,
  timeLimitMinutes,
  attemptsAllowed,
  questions,
  attemptsUsed,
  bestScore,
  passed,
  hasAttemptsLeft,
  prevLessonId,
  nextLessonId,
}: QuizRunnerProps) {
  const t = useTranslations("Quiz");
  const router = useRouter();

  const [phase, setPhase] = useState<"intro" | "running" | "result">("intro");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, StudentAnswer>>({});
  const [result, setResult] = useState<SubmitOk | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  const answeredCount = useMemo(
    () => questions.filter((question) => answers[question.id] !== undefined).length,
    [questions, answers],
  );

  // Countdown; auto-submits the current answers when the time runs out.
  useEffect(() => {
    if (phase !== "running" || deadline === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0 && !submittedRef.current && attemptId) {
        void handleSubmit();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleSubmit closes over the answers state
  }, [phase, deadline, attemptId]);

  async function handleStart() {
    setSubmitting(true);
    const started = await startQuizAttemptAction(lessonId);
    setSubmitting(false);
    if (started.ok) {
      setAttemptId(started.attemptId);
      if (started.timeLimitMinutes !== null) {
        const deadlineMs = Date.parse(started.startedAt) + started.timeLimitMinutes * 60 * 1000;
        setDeadline(deadlineMs);
        setSecondsLeft(Math.max(0, Math.round((deadlineMs - Date.now()) / 1000)));
      } else {
        setDeadline(null);
        setSecondsLeft(null);
      }
      setPhase("running");
    }
  }

  async function handleSubmit() {
    if (submittedRef.current || !attemptId) return;
    submittedRef.current = true;
    setSubmitting(true);
    const actionResult = await submitQuizAttemptAction(attemptId, answers);
    setSubmitting(false);
    if (actionResult.ok) {
      setResult(actionResult);
      setPhase("result");
      router.refresh();
    } else {
      submittedRef.current = false;
    }
  }

  function handleAnswer(questionId: string, value: StudentAnswer) {
    setAnswers((current) => ({ ...current, [questionId]: value }));
  }

  function toggleMultiSelect(questionId: string, optionIndex: number) {
    setAnswers((current) => {
      const existing = Array.isArray(current[questionId]) ? (current[questionId] as number[]) : [];
      const next = existing.includes(optionIndex)
        ? existing.filter((value) => value !== optionIndex)
        : [...existing, optionIndex];
      return { ...current, [questionId]: next };
    });
  }

  // ------------------------------------------------------------------ intro
  if (phase === "intro") {
    return (
      <div className="space-y-4" data-testid="quiz-runner">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-bold sm:text-2xl">{quizTitle}</h2>
          {passed ? (
            <Badge variant="outline" className="border-emerald-600 text-emerald-700">
              <CheckCircle2 aria-hidden className="h-3 w-3" />
              {t("passedBadge")}
            </Badge>
          ) : null}
        </div>

        {quizDescription ? <p className="text-muted-foreground text-sm">{quizDescription}</p> : null}

        <Card size="sm">
          <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
            <p>{t("questionsCount", { count: questions.length })}</p>
            <p>{t("passingScore", { score: passingScore })}</p>
            <p>{timeLimitMinutes !== null ? t("timeLimit", { minutes: timeLimitMinutes }) : ""}</p>
            <p>
              {t("attemptsUsed", {
                used: attemptsUsed,
                allowed:
                  attemptsAllowed === null ? t("unlimitedAttempts") : ` / ${attemptsAllowed}`,
              })}
            </p>
            {bestScore !== null ? <p>{t("bestScore", { score: bestScore })}</p> : null}
          </CardContent>
        </Card>

        {hasAttemptsLeft ? (
          <Button
            onClick={() => void handleStart()}
            disabled={submitting}
            data-testid="quiz-start-button"
          >
            {t("start")}
          </Button>
        ) : (
          <p role="alert" className="text-destructive flex items-center gap-2 text-sm">
            <AlertCircle aria-hidden className="h-4 w-4" />
            {t("noAttemptsLeft")}
          </p>
        )}

        {passed && hasAttemptsLeft ? (
          <p className="text-muted-foreground text-xs">{t("alreadyPassed")}</p>
        ) : null}
      </div>
    );
  }

  // ---------------------------------------------------------------- running
  if (phase === "running") {
    return (
      <div className="space-y-6" data-testid="quiz-runner">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold sm:text-2xl">{quizTitle}</h2>
          {secondsLeft !== null ? (
            <Badge variant="secondary" data-testid="quiz-timer">
              <Clock3 aria-hidden className="h-3 w-3" />
              {t("timeLeft", { time: formatClock(secondsLeft) })}
            </Badge>
          ) : null}
        </div>

        <ol className="space-y-6">
          {questions.map((question, index) => (
            <li key={question.id}>
              <Card size="sm">
                <CardContent className="space-y-3">
                  <p className="text-sm font-semibold">
                    {index + 1}. {question.prompt}
                  </p>
                  <QuestionInput
                    question={question}
                    value={answers[question.id]}
                    onAnswer={(value) => handleAnswer(question.id, value)}
                    onToggle={(optionIndex) => toggleMultiSelect(question.id, optionIndex)}
                  />
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button
            onClick={() => void handleSubmit()}
            disabled={submitting}
            data-testid="quiz-submit-button"
          >
            {t("submit")}
          </Button>
          <p className="text-muted-foreground text-xs">
            {t("answered", { answered: answeredCount, total: questions.length })}
          </p>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------------------- result
  const finalResult = result;
  if (!finalResult) return null;

  return (
    <div className="space-y-6" data-testid="quiz-results">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold sm:text-2xl">{quizTitle}</h2>
        {finalResult.passed ? (
          <Badge variant="outline" className="border-emerald-600 text-emerald-700">
            <CheckCircle2 aria-hidden className="h-3 w-3" />
            {t("passedBadge")}
          </Badge>
        ) : (
          <Badge variant="destructive">{t("failed")}</Badge>
        )}
      </div>

      <Card size="sm">
        <CardContent className="space-y-1 text-sm">
          <p className="text-2xl font-bold" data-testid="quiz-score">
            {t("scoreResult", { score: finalResult.scorePercent })}
          </p>
          <p className="text-muted-foreground">
            {t("correctOfTotal", { correct: finalResult.correctCount, total: finalResult.total })}
          </p>
          {finalResult.timeExpired ? (
            <p role="alert" className="text-destructive text-xs">
              {t("timeExpired")}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {finalResult.courseCompleted && finalResult.certificateVerificationId ? (
        <Card size="sm" data-testid="quiz-course-completed">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="flex items-center gap-2">
              <Award aria-hidden className="h-4 w-4 text-amber-600" />
              {t("courseCompleted")}
            </p>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" asChild>
                <Link href={`/verify/${finalResult.certificateVerificationId}`}>
                  {t("certificateLink")}
                </Link>
              </Button>
              <Button size="sm" asChild>
                <a href={`/api/certificates/${finalResult.certificateVerificationId}/pdf`}>
                  {t("downloadPdf")}
                </a>
              </Button>
            </span>
          </CardContent>
        </Card>
      ) : null}

      {finalResult.results.length > 0 ? (
        <ol className="space-y-4">
          {finalResult.results.map((questionResult) => (
            <li key={questionResult.questionId}>
              <Card size="sm">
                <CardContent className="space-y-2 text-sm">
                  <p className="flex items-start gap-2 font-semibold">
                    {questionResult.correct ? (
                      <CheckCircle2
                        aria-hidden
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      />
                    ) : (
                      <XCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    )}
                    {questionResult.prompt}
                  </p>
                  <ResultRow
                    label={t("yourAnswer")}
                    value={formatAnswer(questionResult.type, questionResult.chosenAnswer, t)}
                  />
                  {!questionResult.correct ? (
                    <ResultRow
                      label={t("correctAnswer")}
                      value={formatAnswer(questionResult.type, questionResult.correctAnswer, t)}
                    />
                  ) : null}
                  {questionResult.explanation ? (
                    <p className="text-muted-foreground text-xs">
                      {t("explanation")}: {questionResult.explanation}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        {finalResult.passed && nextLessonId ? (
          <Button asChild data-testid="quiz-next-lesson">
            <Link href={`/learn/${courseSlug}/${nextLessonId}`}>{t("nextLesson")}</Link>
          </Button>
        ) : null}
        {finalResult.attemptsLeft === null || finalResult.attemptsLeft > 0 ? (
          <Button
            variant="outline"
            onClick={() => {
              setResult(null);
              setAnswers({});
              setAttemptId(null);
              submittedRef.current = false;
              setPhase("intro");
            }}
            disabled={submitting}
          >
            {t("retry")}
          </Button>
        ) : null}
        <div className="ms-auto flex gap-2">
          {prevLessonId ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/learn/${courseSlug}/${prevLessonId}`} rel="prev">
                {t("previousLesson")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-xs">
      <span className="text-muted-foreground">{label}: </span>
      {value}
    </p>
  );
}

function formatAnswer(
  type: string,
  answer: StudentAnswer,
  t: ReturnType<typeof useTranslations<"Quiz">>,
): string {
  if (answer === undefined) return "—";
  if (type === "TRUE_FALSE") {
    if (typeof answer === "boolean") return answer ? t("trueLabel") : t("falseLabel");
  }
  if (type === "MULTIPLE_CHOICE") {
    if (typeof answer === "number") return `#${answer + 1}`;
  }
  if (type === "MULTI_SELECT") {
    if (Array.isArray(answer))
      return answer.length > 0 ? answer.map((value) => `#${value + 1}`).join(", ") : "—";
  }
  if (typeof answer === "string") return answer;
  return String(answer);
}

function formatClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

interface QuestionInputProps {
  question: RunnerQuestion;
  value: StudentAnswer;
  onAnswer: (value: StudentAnswer) => void;
  onToggle: (optionIndex: number) => void;
}

function QuestionInput({ question, value, onAnswer, onToggle }: QuestionInputProps) {
  const t = useTranslations("Quiz");

  if (question.type === "TRUE_FALSE") {
    return (
      <div className="flex gap-3">
        <Button
          type="button"
          variant={value === true ? "default" : "outline"}
          size="sm"
          onClick={() => onAnswer(true)}
          aria-pressed={value === true}
        >
          {t("trueLabel")}
        </Button>
        <Button
          type="button"
          variant={value === false ? "default" : "outline"}
          size="sm"
          onClick={() => onAnswer(false)}
          aria-pressed={value === false}
        >
          {t("falseLabel")}
        </Button>
      </div>
    );
  }

  if (question.type === "SHORT_ANSWER") {
    return (
      <Input
        type="text"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onAnswer(event.target.value)}
        placeholder={t("answerHint")}
        aria-label={t("answerHint")}
      />
    );
  }

  if (question.options === null) return null;

  if (question.type === "MULTIPLE_CHOICE") {
    return (
      <div className="space-y-2">
        {question.options.map((option, index) => (
          <Label key={index} className="flex cursor-pointer items-center gap-2 text-sm font-normal">
            <input
              type="radio"
              name={`question-${question.id}`}
              checked={value === index}
              onChange={() => onAnswer(index)}
              className="accent-primary h-4 w-4"
            />
            {option}
          </Label>
        ))}
      </div>
    );
  }

  // MULTI_SELECT
  const selected = Array.isArray(value) ? value : [];
  return (
    <div className="space-y-2">
      {question.options.map((option, index) => (
        <Label key={index} className="flex cursor-pointer items-center gap-2 text-sm font-normal">
          <input
            type="checkbox"
            checked={selected.includes(index)}
            onChange={() => onToggle(index)}
            className="accent-primary h-4 w-4"
          />
          {option}
        </Label>
      ))}
    </div>
  );
}

// The attempt start is recorded server-side (startedAt) so the time limit
// is enforced at submission time, never trusted from this client.
