import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_REVIEW_SORTS,
  REVIEW_RATING_STATUSES,
  type AdminReviewsQuery,
} from "@/lib/validations/reviews";

export interface ReviewsFiltersProps {
  locale: string;
  query: AdminReviewsQuery;
}

/**
 * Reviews moderation search + filters + sort (P6-05) as a plain GET form —
 * progressive enhancement like the other admin lists: works without
 * JavaScript, every field round-trips through the URL.
 */
export async function ReviewsFilters({ locale, query }: ReviewsFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Admin.reviews" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/admin/reviews`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="admin-reviews-filters"
    >
      <div className="relative min-w-0 flex-[1_1_16rem]">
        <Search
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2"
        />
        <Input
          type="search"
          name="q"
          defaultValue={query.q ?? ""}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          className="ps-9"
        />
      </div>

      <select
        name="status"
        defaultValue={query.status ?? ""}
        aria-label={t("filterStatus")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allStatuses")}</option>
        {REVIEW_RATING_STATUSES.map((status) => (
          <option key={status} value={status}>
            {t(`statuses.${status}`)}
          </option>
        ))}
      </select>

      <select
        name="sort"
        defaultValue={query.sort}
        aria-label={t("sortBy")}
        className={`${selectClass} w-auto`}
      >
        {ADMIN_REVIEW_SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {t(`sorts.${sort}`)}
          </option>
        ))}
      </select>

      <Button type="submit">{t("applyFilters")}</Button>
      <Button type="reset" variant="ghost">
        {t("clearFilters")}
      </Button>
    </form>
  );
}
