import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ReviewDecisionActions } from "@/components/admin/review-decision-actions";
import { ReviewsFilters } from "@/components/admin/reviews-filters";
import { ReviewsPagination } from "@/components/admin/reviews-pagination";
import { StarRating } from "@/components/catalog/star-rating";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { requireRoleOrRedirect } from "@/lib/guards";
import { listAdminReviews } from "@/lib/reviews";
import { parseAdminReviewsQuery } from "@/lib/validations/reviews";

export const metadata: Metadata = {
  title: "Reviews — Admin — CodeLap",
};

interface AdminReviewsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Review moderation queue (P6-05, spec §14/§12): submitted reviews wait here
 * for an ADMIN decision — approve and the review reaches the course page and
 * feeds the public rating (the aggregate recomputes on every decision),
 * reject and it never does, delete removes it entirely. Search, status
 * filter, sort, and pagination round-trip through the URL. The (admin)
 * layout guards ADMIN on every request; the page re-checks as defense in
 * depth.
 */
export default async function AdminReviewsPage({
  params,
  searchParams,
}: AdminReviewsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.reviews" });

  const query = parseAdminReviewsQuery(await searchParams);
  const listing = await listAdminReviews(query);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-reviews-title">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          <span data-testid="admin-reviews-subtitle">{t("subtitle")}</span>{" "}
          <span data-testid="admin-reviews-count">
            {t("resultCount", { count: listing.total })}
          </span>
        </p>
      </div>

      <ReviewsFilters locale={locale} query={query} />

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="admin-reviews-empty">
          {t("noResults")}
        </p>
      ) : (
        <div
          className="bg-card mt-6 overflow-x-auto rounded-lg border"
          data-testid="admin-reviews-table"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/40 border-b text-start">
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colReviewer")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCourse")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colRating")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colReview")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colStatus")}
                </th>
                <th scope="col" className="px-4 py-3 text-end font-medium">
                  {t("colActions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.items.map((item) => (
                <tr key={item.id} className="border-b last:border-0" data-testid="admin-review-row">
                  <td className="px-4 py-3">
                    <span className="block font-medium">{item.userName}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {item.userEmail}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/courses/${item.courseSlug}`}
                      className="font-medium hover:underline"
                    >
                      {item.courseTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <StarRating
                      rating={item.rating}
                      label={t("starsAria", { count: item.rating })}
                    />
                  </td>
                  <td className="max-w-80 px-4 py-3">
                    <span className="text-muted-foreground block text-xs" title={item.comment}>
                      {item.comment.length > 160
                        ? `${item.comment.slice(0, 160)}…`
                        : item.comment}
                    </span>
                    <span className="text-muted-foreground/70 block text-xs">
                      {t("helpfulVotes", { count: item.helpfulCount })}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        item.status === "APPROVED"
                          ? "default"
                          : item.status === "REJECTED"
                            ? "destructive"
                            : "outline"
                      }
                      data-testid="admin-review-status"
                    >
                      {t(`statuses.${item.status}`)}
                    </Badge>
                    {item.moderatedAt ? (
                      <span className="text-muted-foreground block text-xs">
                        {t("moderatedOn", { date: dateFormat.format(item.moderatedAt) })}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <ReviewDecisionActions reviewId={item.id} status={item.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8">
        <ReviewsPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </div>
  );
}
