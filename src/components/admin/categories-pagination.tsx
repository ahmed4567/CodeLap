import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  adminCategoriesQueryToParams,
  type AdminCategoriesQuery,
} from "@/lib/validations/admin-categories";

export interface CategoriesPaginationProps {
  locale: string;
  query: AdminCategoriesQuery;
  page: number;
  pageCount: number;
}

function pageHref(query: AdminCategoriesQuery, page: number): string {
  const params = adminCategoriesQueryToParams({ ...query, page });
  const qs = params.toString();
  // Unlocalized on purpose: the i18n Link adds the active locale prefix
  // itself — a pre-localized href would double it (/en/en/…).
  return qs ? `/admin/categories?${qs}` : "/admin/categories";
}

/** Server-rendered pagination for the admin categories list (P6-03). */
export async function CategoriesPagination({
  locale,
  query,
  page,
  pageCount,
}: CategoriesPaginationProps) {
  const t = await getTranslations({ locale, namespace: "Admin.categories" });
  if (pageCount <= 1) return null;

  const hasPrev = page > 1;
  const hasNext = page < pageCount;

  return (
    <nav
      aria-label={t("paginationLabel")}
      className="flex items-center justify-center gap-2"
      data-testid="admin-categories-pagination"
    >
      {hasPrev ? (
        <Button variant="outline" size="sm" asChild>
          <Link href={pageHref(query, page - 1)} rel="prev">
            <ChevronLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
            {t("previous")}
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled aria-disabled="true">
          <ChevronLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
          {t("previous")}
        </Button>
      )}

      <span className="text-muted-foreground text-sm" aria-live="polite">
        {t("pageIndicator", { page, pageCount })}
      </span>

      {hasNext ? (
        <Button variant="outline" size="sm" asChild>
          <Link href={pageHref(query, page + 1)} rel="next">
            {t("next")}
            <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="sm" disabled aria-disabled="true">
          {t("next")}
          <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
        </Button>
      )}
    </nav>
  );
}
