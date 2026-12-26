import { getTranslations } from "next-intl/server";
import { Clock3, Lock, Paperclip, PlayCircle, FileText, ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { CurriculumSection } from "@/lib/catalog";

export interface CurriculumListProps {
  locale: string;
  sections: CurriculumSection[];
  /** Whether the viewer may open all lessons (enrolled) or previews only. */
  canAccessAll: boolean;
}

const lessonIcons = {
  VIDEO: PlayCircle,
  TEXT: FileText,
  RESOURCE: Paperclip,
  EXTERNAL: ExternalLink,
  QUIZ: FileText,
} as const;

/**
 * Course curriculum for the details page (P2-04). Guests see the full
 * outline with titles and durations; non-preview lessons are visibly locked
 * and never link anywhere — the lesson content itself is only delivered by
 * the authenticated player in Phase 3.
 */
export async function CurriculumList({ locale, sections, canAccessAll }: CurriculumListProps) {
  const t = await getTranslations({ locale, namespace: "CourseDetails" });

  return (
    <ol className="space-y-4" data-testid="course-curriculum">
      {sections.map((section, index) => (
        <li key={section.id} className="rounded-lg border">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
            <h3 className="font-medium">
              {t("sectionHeading", { index: index + 1, title: section.title })}
            </h3>
            <span className="text-muted-foreground text-xs">
              {t("sectionLessonCount", {
                count: section.lessons.length,
              })}
            </span>
          </div>
          <ul className="divide-y">
            {section.lessons.map((lesson) => {
              const Icon = lessonIcons[lesson.type];
              const unlocked = canAccessAll || lesson.isPreview;
              return (
                <li
                  key={lesson.id}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm"
                  data-lesson-id={lesson.id}
                  data-lesson-locked={unlocked ? "false" : "true"}
                >
                  <Icon aria-hidden className="text-muted-foreground h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                  {lesson.isPreview && !canAccessAll ? (
                    <Badge variant="secondary" className="shrink-0">
                      {t("previewLabel")}
                    </Badge>
                  ) : null}
                  {unlocked ? null : (
                    <Lock
                      aria-label={t("lockedLesson")}
                      className="text-muted-foreground h-4 w-4 shrink-0"
                    />
                  )}
                  {lesson.durationMinutes !== null ? (
                    <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs">
                      <Clock3 aria-hidden className="h-3.5 w-3.5" />
                      {lesson.durationMinutes}m
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}
