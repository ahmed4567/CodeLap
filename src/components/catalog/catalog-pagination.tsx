import { getTranslations } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { catalogQueryToParams, type CatalogQuery } from "@/lib/validations/catalog";

export interface CatalogPaginationProps {
  locale: string;
  query: CatalogQuery;
  page: number;
  pageCount: number;
}

function pageHref(locale: string, query: CatalogQuery, page: number): string {
  const params = catalogQueryToParams({ ...query, page });
  const qs = params.toString();
  return qs ? `/${locale}/courses?${qs}` : `/${locale}/courses`;
}

/** Server-rendered pagination for the catalog (P2-02). */
export async function CatalogPagination({
  locale,
  query,
  page,
  pageCount,
}: CatalogPaginationProps) {
  const t = await getTranslations({ locale, namespace: "Catalog" });
  if (pageCount <= 1) return null;

  const hasPrev = page > 1;
  const hasNext = page < pageCount;

  return (
    <nav
      aria-label={t("paginationLabel")}
      className="flex items-center justify-center gap-2"
      data-testid="catalog-pagination"
    >
      {hasPrev ? (
        <Button variant="outline" size="sm" asChild>
          <Link href={pageHref(locale, query, page - 1)} rel="prev">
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
          <Link href={pageHref(locale, query, page + 1)} rel="next">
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
