"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2, Bookmark, StickyNote, Trash2, ExternalLink, Paperclip } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  addNoteAction,
  deleteNoteAction,
  markLessonCompleteAction,
  saveVideoPositionAction,
  toggleBookmarkAction,
} from "@/actions/learning";
import type { PlayerLesson } from "@/lib/learning";
import { Link } from "@/i18n/navigation";

export interface PlayerNote {
  id: string;
  body: string;
  videoSeconds: number | null;
  createdAt: string | Date;
}

export interface LessonPlayerProps {
  courseSlug: string;
  courseTitle: string;
  lesson: PlayerLesson;
  prevLessonId: string | null;
  nextLessonId: string | null;
  completedAt: Date | string | null;
  videoPositionSeconds: number;
  bookmarked: boolean;
  notes: PlayerNote[];
  locale: string;
}

const POSITION_SAVE_INTERVAL_SECONDS = 5;

/**
 * Lesson player (P3-02, P3-03): renders the lesson by type, saves the
 * video playback position for resume, marks completion, toggles the
 * bookmark, and manages personal notes. All rules are enforced by the
 * server actions — this component only renders state and dispatches.
 */
export function LessonPlayer({
  courseSlug,
  courseTitle,
  lesson,
  prevLessonId,
  nextLessonId,
  completedAt,
  videoPositionSeconds,
  bookmarked,
  notes,
}: LessonPlayerProps) {
  const t = useTranslations("Student");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isBookmarked, setIsBookmarked] = useState(bookmarked);
  const [noteBody, setNoteBody] = useState("");
  const [noteError, setNoteError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastSavedRef = useRef(0);

  const completed = Boolean(completedAt);

  // Resume playback at the saved position (cross-device sync, P3-03).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoPositionSeconds) return;
    const resume = () => {
      if (video.currentTime < videoPositionSeconds) {
        video.currentTime = videoPositionSeconds;
      }
    };
    video.addEventListener("loadedmetadata", resume, { once: true });
    return () => video.removeEventListener("loadedmetadata", resume);
  }, [videoPositionSeconds]);

  function handleTimeUpdate(event: React.SyntheticEvent<HTMLVideoElement>) {
    const seconds = event.currentTarget.currentTime;
    // Throttle position saves to one every 5 seconds.
    if (seconds - lastSavedRef.current < POSITION_SAVE_INTERVAL_SECONDS) return;
    lastSavedRef.current = seconds;
    void saveVideoPositionAction(lesson.id, seconds);
  }

  function handleMarkComplete() {
    startTransition(async () => {
      const result = await markLessonCompleteAction(lesson.id);
      if (result.ok) router.refresh();
    });
  }

  function handleToggleBookmark() {
    startTransition(async () => {
      const result = await toggleBookmarkAction(lesson.id);
      if (result.ok) setIsBookmarked(result.bookmarked);
    });
  }

  function handleAddNote() {
    setNoteError(false);
    if (noteBody.trim().length === 0) {
      setNoteError(true);
      return;
    }
    startTransition(async () => {
      const result = await addNoteAction(lesson.id, noteBody.trim());
      if (result.ok) {
        setNoteBody("");
        router.refresh();
      } else {
        setNoteError(true);
      }
    });
  }

  function handleDeleteNote(noteId: string) {
    startTransition(async () => {
      const result = await deleteNoteAction(noteId);
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-6" data-testid="lesson-player">
      {/* Lesson header */}
      <div>
        <p className="text-muted-foreground text-xs">{courseTitle}</p>
        <h2 className="text-xl font-bold sm:text-2xl" data-testid="current-lesson-title">
          {lesson.title}
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t(`lessonType.${lesson.type}`)}</Badge>
          {completed ? (
            <Badge variant="outline" data-testid="lesson-completed-badge">
              <CheckCircle2 aria-hidden className="h-3 w-3" />
              {t("completedLessonBadge")}
            </Badge>
          ) : null}
        </div>
      </div>

      {/* Lesson content by type */}
      {lesson.type === "VIDEO" && lesson.videoUrl ? (
        <video
          ref={videoRef}
          controls
          preload="metadata"
          onTimeUpdate={handleTimeUpdate}
          className="aspect-video w-full rounded-lg bg-black"
          data-testid="lesson-video"
        >
          <source src={lesson.videoUrl} />
        </video>
      ) : null}

      {lesson.type === "TEXT" && lesson.content ? (
        <Card size="sm">
          <CardContent className="text-foreground/90 whitespace-pre-line text-sm leading-relaxed">
            {lesson.content}
          </CardContent>
        </Card>
      ) : null}

      {lesson.type === "EXTERNAL" && lesson.externalUrl ? (
        <Card size="sm">
          <CardContent className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-sm">{t("externalLessonHint")}</p>
            <Button size="sm" variant="outline" asChild>
              <a href={lesson.externalUrl} target="_blank" rel="noreferrer noopener">
                <ExternalLink aria-hidden className="h-4 w-4" />
                {t("openExternal")}
              </a>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Resources */}
      {lesson.resources.length > 0 ? (
        <section aria-label={t("resourcesHeading")}>
          <h3 className="text-muted-foreground mb-2 text-xs font-semibold uppercase">
            <Paperclip aria-hidden className="mr-1 inline h-3 w-3" />
            {t("resourcesHeading")}
          </h3>
          <ul className="space-y-1">
            {lesson.resources.map((resource) => (
              <li key={resource.id}>
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-sm underline-offset-4 hover:underline"
                >
                  {resource.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Actions: complete + bookmark + prev/next (P3-02) */}
      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        <Button
          onClick={handleMarkComplete}
          disabled={isPending || completed}
          variant={completed ? "secondary" : "default"}
          data-testid="mark-complete-button"
        >
          <CheckCircle2 aria-hidden className="h-4 w-4" />
          {completed ? t("alreadyCompleted") : t("markComplete")}
        </Button>

        <Button
          onClick={handleToggleBookmark}
          disabled={isPending}
          variant="outline"
          aria-pressed={isBookmarked}
          data-testid="bookmark-button"
        >
          <Bookmark aria-hidden className="h-4 w-4" />
          {isBookmarked ? t("bookmarked") : t("bookmark")}
        </Button>

        <div className="ms-auto flex gap-2">
          {prevLessonId ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/learn/${courseSlug}/${prevLessonId}`} rel="prev">
                {t("previousLesson")}
              </Link>
            </Button>
          ) : null}
          {nextLessonId ? (
            <Button size="sm" asChild data-testid="next-lesson-button">
              <Link href={`/learn/${courseSlug}/${nextLessonId}`} rel="next">
                {t("nextLesson")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Notes (P3-04) */}
      <section aria-labelledby="notes-heading" className="border-t pt-4">
        <h3 id="notes-heading" className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <StickyNote aria-hidden className="h-4 w-4" />
          {t("notesHeading")}
        </h3>

        <div className="flex gap-2">
          <Textarea
            value={noteBody}
            onChange={(event) => setNoteBody(event.target.value)}
            placeholder={t("notePlaceholder")}
            rows={2}
            aria-label={t("notePlaceholder")}
            className="text-sm"
            data-testid="note-input"
          />
          <Button
            onClick={handleAddNote}
            disabled={isPending}
            className="self-end"
            data-testid="add-note-button"
          >
            {t("addNote")}
          </Button>
        </div>
        {noteError ? (
          <p role="alert" className="text-destructive mt-2 text-xs">
            {t("noteError")}
          </p>
        ) : null}

        {notes.length > 0 ? (
          <ul className="mt-4 space-y-2" data-testid="notes-list">
            {notes.map((note) => (
              <li key={note.id} className="bg-muted/40 rounded-md p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="whitespace-pre-line">{note.body}</p>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDeleteNote(note.id)}
                    disabled={isPending}
                    aria-label={t("deleteNote")}
                    className="h-6 w-6 shrink-0 [&_svg]:size-3.5"
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-3 text-xs">{t("noNotes")}</p>
        )}
      </section>
    </div>
  );
}
