import { getTranslations } from "next-intl/server";
import { Star, Clock3, BookOpen, Globe } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { CourseListItem } from "@/lib/catalog";
import { Link } from "@/i18n/navigation";

export interface CourseCardProps {
  course: CourseListItem;
  enrolled: boolean;
  locale: string;
}

/** Helper shared by card and details page. */
export function formatPrice(
  pricingModel: CourseListItem["pricingModel"],
  price: string | null,
  currency: string | null,
  labels: { free: string; subscription: string },
): string {
  if (pricingModel === "FREE") return labels.free;
  if (pricingModel === "SUBSCRIPTION") return labels.subscription;
  if (price === null) return "—";
  return `${currency ?? "USD"} ${price}`;
}

/** Catalog course card (APP_SPEC §4.2). */
export async function CourseCard({ course, enrolled, locale }: CourseCardProps) {
  const t = await getTranslations({ locale, namespace: "Catalog" });
  const tLevel = await getTranslations({ locale, namespace: "CourseDetails" });

  const price = formatPrice(course.pricingModel, course.price, course.currency, {
    free: t("priceFree"),
    subscription: t("priceSubscription"),
  });

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary">{tLevel(`level.${course.level}`)}</Badge>
          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Globe aria-hidden className="h-3.5 w-3.5" />
            <span>{course.language.toUpperCase()}</span>
          </div>
        </div>
        <CardTitle className="text-base leading-snug">
          <Link
            href={`/courses/${course.slug}`}
            className="hover:underline"
            data-course-slug={course.slug}
          >
            {course.title}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="text-muted-foreground line-clamp-2 text-sm">{course.shortDescription}</p>
        <div className="text-sm">{course.instructorName}</div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span className="flex items-center gap-1">
            <Star aria-hidden className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {course.ratingAverage > 0
              ? t("ratingValue", { rating: course.ratingAverage.toFixed(1) })
              : t("ratingNone")}
            <span className="text-muted-foreground/70">({course.ratingCount})</span>
          </span>
          <span className="flex items-center gap-1">
            <Clock3 aria-hidden className="h-3.5 w-3.5" />
            {t("durationHours", { hours: Math.round(course.estimatedMinutes / 60) })}
          </span>
          <span className="flex items-center gap-1">
            <BookOpen aria-hidden className="h-3.5 w-3.5" />
            {t("lessonCount", { count: course.lessonCount })}
          </span>
          <span>{course.category.name}</span>
        </div>
      </CardContent>
      <CardFooter className="flex items-center justify-between">
        <span className="font-semibold">{price}</span>
        {enrolled ? (
          <Badge variant="outline" data-enrolled="true">
            {t("enrolled")}
          </Badge>
        ) : null}
      </CardFooter>
    </Card>
  );
}
