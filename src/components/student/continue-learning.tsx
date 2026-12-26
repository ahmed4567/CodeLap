import { getTranslations } from "next-intl/server";
import { PlayCircle } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { ContinueLearningItem } from "@/lib/learning";
import { Link } from "@/i18n/navigation";

export interface ContinueLearningListProps {
  items: ContinueLearningItem[];
  locale: string;
}

/** Continue-learning cards on the dashboard (P3-01). */
export async function ContinueLearningList({ items, locale }: ContinueLearningListProps) {
  const t = await getTranslations({ locale, namespace: "Student" });

  if (items.length === 0) {
    return (
      <Card size="sm">
        <CardContent className="text-muted-foreground py-6 text-center text-sm">
          {t("continueEmpty")}
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2" data-testid="continue-learning">
      {items.map((item) => (
        <li key={item.courseSlug}>
          <Card size="sm">
            <CardContent className="flex flex-col gap-3">
              <div>
                <h3 className="font-semibold leading-snug">{item.courseTitle}</h3>
                <p className="text-muted-foreground mt-1 text-xs">
                  {t("nextLesson")}: {item.nextLessonTitle}
                </p>
              </div>
              <div
                className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
                role="progressbar"
                aria-valuenow={item.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("progressLabel")}
              >
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${item.progressPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground text-xs">
                  {t("progressPercent", { percent: item.progressPercent })}
                </span>
                <Button size="sm" asChild>
                  <Link
                    href={`/learn/${item.courseSlug}/${item.nextLessonId}`}
                    data-testid={`continue-${item.courseSlug}`}
                  >
                    <PlayCircle aria-hidden className="h-4 w-4" />
                    {t("continueButton")}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}
