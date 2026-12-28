import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_ENROLLMENT_PAYMENT_FILTERS,
  ADMIN_ENROLLMENT_SORTS,
  ADMIN_ENROLLMENT_STATUS_FILTERS,
  type AdminEnrollmentsQuery,
} from "@/lib/validations/admin-enrollments";

export interface EnrollmentsFiltersProps {
  locale: string;
  query: AdminEnrollmentsQuery;
}

/**
 * Enrollments search + filters + sort (P6-06) as a plain GET form — the same
 * progressive-enhancement pattern as the users list: works without
 * JavaScript, every field round-trips through the URL, links are shareable.
 */
export async function EnrollmentsFilters({ locale, query }: EnrollmentsFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Admin.enrollments" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/admin/enrollments`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="admin-enrollments-filters"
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
        {ADMIN_ENROLLMENT_STATUS_FILTERS.map((status) => (
          <option key={status} value={status}>
            {t(`statuses.${status}`)}
          </option>
        ))}
      </select>

      <select
        name="payment"
        defaultValue={query.payment ?? ""}
        aria-label={t("filterPayment")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allPayments")}</option>
        {ADMIN_ENROLLMENT_PAYMENT_FILTERS.map((payment) => (
          <option key={payment} value={payment}>
            {t(`payments.${payment}`)}
          </option>
        ))}
      </select>

      <select
        name="sort"
        defaultValue={query.sort}
        aria-label={t("sortBy")}
        className={`${selectClass} w-auto`}
      >
        {ADMIN_ENROLLMENT_SORTS.map((sort) => (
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
