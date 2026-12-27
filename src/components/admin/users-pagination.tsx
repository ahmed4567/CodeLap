import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  adminUsersQueryToParams,
  type AdminUsersQuery,
} from "@/lib/validations/admin-users";

export interface UsersPaginationProps {
  locale: string;
  query: AdminUsersQuery;
  page: number;
  pageCount: number;
}

function pageHref(query: AdminUsersQuery, page: number): string {
  const params = adminUsersQueryToParams({ ...query, page });
  const qs = params.toString();
  // Unlocalized on purpose: the i18n Link adds the active locale prefix
  // itself — a pre-localized href would double it (/en/en/…).
  return qs ? `/admin/users?${qs}` : "/admin/users";
}

/** Server-rendered pagination for the admin users list (P6-02). */
export async function UsersPagination({ locale, query, page, pageCount }: UsersPaginationProps) {
  const t = await getTranslations({ locale, namespace: "Admin.users" });
  if (pageCount <= 1) return null;

  const hasPrev = page > 1;
  const hasNext = page < pageCount;

  return (
    <nav
      aria-label={t("paginationLabel")}
      className="flex items-center justify-center gap-2"
      data-testid="admin-users-pagination"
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
