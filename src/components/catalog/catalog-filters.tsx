import { getTranslations } from "next-intl/server";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CategoryOption } from "@/lib/catalog";
import {
  CATALOG_SORTS,
  COURSE_LEVELS,
  DURATION_BUCKETS,
  PRICE_FILTERS,
  type CatalogQuery,
} from "@/lib/validations/catalog";

export interface CatalogFiltersProps {
  locale: string;
  query: CatalogQuery;
  categories: CategoryOption[];
}

/**
 * Catalog search + filters + sorting (P2-03) as a plain GET form: it works
 * without JavaScript (progressive enhancement) and every field round-trips
 * through the URL so results are shareable.
 */
export async function CatalogFilters({ locale, query, categories }: CatalogFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Catalog" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/courses`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="catalog-filters"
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

      {/* Category filter — native select so the form stays no-JS friendly. */}
      <select
        name="category"
        defaultValue={query.category ?? ""}
        aria-label={t("filterCategory")}
        className={selectClass}
      >
        <option value="">{t("filterAllCategories")}</option>
        {categories.map((category) => (
          <option key={category.slug} value={category.slug}>
            {category.name}
          </option>
        ))}
      </select>

      <select
        name="level"
        defaultValue={query.level ?? ""}
        aria-label={t("filterLevel")}
        className={selectClass}
      >
        <option value="">{t("filterAllLevels")}</option>
        {COURSE_LEVELS.map((level) => (
          <option key={level} value={level}>
            {t(`levels.${level}`)}
          </option>
        ))}
      </select>

      <select
        name="duration"
        defaultValue={query.duration ?? ""}
        aria-label={t("filterDuration")}
        className={selectClass}
      >
        <option value="">{t("filterAllDurations")}</option>
        {DURATION_BUCKETS.map((bucket) => (
          <option key={bucket} value={bucket}>
            {t(`durations.${bucket}`)}
          </option>
        ))}
      </select>

      <select
        name="price"
        defaultValue={query.price ?? ""}
        aria-label={t("filterPrice")}
        className={selectClass}
      >
        <option value="">{t("filterAllPrices")}</option>
        {PRICE_FILTERS.map((price) => (
          <option key={price} value={price}>
            {t(`prices.${price}`)}
          </option>
        ))}
      </select>

      <select
        name="rating"
        defaultValue={query.rating !== undefined ? String(query.rating) : ""}
        aria-label={t("filterRating")}
        className={selectClass}
      >
        <option value="">{t("filterAllRatings")}</option>
        <option value="4">4+</option>
        <option value="3">3+</option>
        <option value="2">2+</option>
      </select>

      <select
        name="language"
        defaultValue={query.language ?? ""}
        aria-label={t("filterLanguage")}
        className={selectClass}
      >
        <option value="">{t("filterAllLanguages")}</option>
        <option value="en">English</option>
        <option value="ar">العربية</option>
      </select>

      <select
        name="sort"
        defaultValue={query.sort}
        aria-label={t("sortBy")}
        className={selectClass}
      >
        {CATALOG_SORTS.map((sort) => (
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
