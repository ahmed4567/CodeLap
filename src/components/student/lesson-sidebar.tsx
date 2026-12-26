import { getTranslations } from "next-intl/server";
import { CheckCircle2, Lock, PlayCircle } from "lucide-react";

import type { PlayerSection } from "@/lib/learning";
import type { LessonProgressInfo } from "@/lib/learning";
import { Link } from "@/i18n/navigation";

export interface LessonSidebarProps {
  courseSlug: string;
  title: string;
  sections: PlayerSection[];
  currentLessonId: string;
  progressMap: Map<string, LessonProgressInfo>;
  locale: string;
}

/**
 * Sidebar curriculum with completion indicators and the current-lesson
 * marker (P3-02). Section progress is computed from the map.
 */
export async function LessonSidebar({
  courseSlug,
  title,
  sections,
  currentLessonId,
  progressMap,
  locale,
}: LessonSidebarProps) {
  const t = await getTranslations({ locale, namespace: "Student" });

  return (
    <nav
      aria-label={t("curriculumLabel")}
      className="max-h-[80vh] overflow-y-auto rounded-lg border"
      data-testid="lesson-sidebar"
    >
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-semibold leading-snug">{title}</h2>
      </div>
      <ol className="divide-y">
        {sections.map((section, index) => {
          const done = section.lessons.filter(
            (lesson) => progressMap.get(lesson.id)?.completedAt,
          ).length;
          return (
            <li key={section.id}>
              <div className="bg-muted/40 flex items-center justify-between px-4 py-2">
                <h3 className="text-xs font-semibold">
                  {t("sectionHeading", { index: index + 1, title: section.title })}
                </h3>
                <span className="text-muted-foreground text-[11px]">
                  {t("sectionProgress", { done, total: section.lessons.length })}
                </span>
              </div>
              <ul>
                {section.lessons.map((lesson) => {
                  const isCurrent = lesson.id === currentLessonId;
                  const completed = Boolean(progressMap.get(lesson.id)?.completedAt);
                  return (
                    <li key={lesson.id}>
                      <Link
                        href={`/learn/${courseSlug}/${lesson.id}`}
                        aria-current={isCurrent ? "page" : undefined}
                        className={`flex items-center gap-2 px-4 py-2 text-sm ${
                          isCurrent ? "bg-muted font-medium" : "hover:bg-muted/50"
                        }`}
                        data-testid={`sidebar-lesson-${lesson.id}`}
                      >
                        {completed ? (
                          <CheckCircle2
                            aria-hidden
                            className="h-4 w-4 shrink-0 text-emerald-600"
                          />
                        ) : isCurrent ? (
                          <PlayCircle aria-hidden className="h-4 w-4 shrink-0" />
                        ) : (
                          <Lock aria-hidden className="text-muted-foreground h-4 w-4 shrink-0" />
                        )}
                        <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                        {lesson.durationMinutes !== null ? (
                          <span className="text-muted-foreground shrink-0 text-[11px]">
                            {lesson.durationMinutes}m
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
