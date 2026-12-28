import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_CATEGORY_SORTS,
  type AdminCategoriesQuery,
} from "@/lib/validations/admin-categories";

export interface CategoriesFiltersProps {
  locale: string;
  query: AdminCategoriesQuery;
}

/**
 * Categories search + sort (P6-03) as a plain GET form — works without
 * JavaScript and keeps every filter in the URL, like the other admin lists.
 */
export async function CategoriesFilters({ locale, query }: CategoriesFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Admin.categories" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/admin/categories`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="admin-categories-filters"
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
        name="sort"
        defaultValue={query.sort}
        aria-label={t("sortBy")}
        className={`${selectClass} w-auto`}
      >
        {ADMIN_CATEGORY_SORTS.map((sort) => (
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
