import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_COURSE_PRICING_FILTERS,
  ADMIN_COURSE_SORTS,
  ADMIN_COURSE_STATUS_FILTERS,
  type AdminCoursesQuery,
} from "@/lib/validations/admin-courses";

export interface CoursesFiltersProps {
  locale: string;
  query: AdminCoursesQuery;
  categories: { id: string; name: string; slug: string }[];
}

/**
 * Courses search + filters + sort (P6-03) as a plain GET form — the same
 * progressive-enhancement pattern as the users and enrollments lists:
 * works without JavaScript, every field round-trips through the URL, and
 * links are shareable.
 */
export async function CoursesFilters({ locale, query, categories }: CoursesFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Admin.courses" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/admin/courses`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="admin-courses-filters"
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
        name="category"
        defaultValue={query.category ?? ""}
        aria-label={t("filterCategory")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allCategories")}</option>
        {categories.map((category) => (
          <option key={category.slug} value={category.slug}>
            {category.name}
          </option>
        ))}
      </select>

      <select
        name="status"
        defaultValue={query.status ?? ""}
        aria-label={t("filterStatus")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allStatuses")}</option>
        {ADMIN_COURSE_STATUS_FILTERS.map((status) => (
          <option key={status} value={status}>
            {t(`statuses.${status}`)}
          </option>
        ))}
      </select>

      <select
        name="pricing"
        defaultValue={query.pricing ?? ""}
        aria-label={t("filterPricing")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allPricing")}</option>
        {ADMIN_COURSE_PRICING_FILTERS.map((pricing) => (
          <option key={pricing} value={pricing}>
            {t(`pricing.${pricing}`)}
          </option>
        ))}
      </select>

      <select
        name="sort"
        defaultValue={query.sort}
        aria-label={t("sortBy")}
        className={`${selectClass} w-auto`}
      >
        {ADMIN_COURSE_SORTS.map((sort) => (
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
