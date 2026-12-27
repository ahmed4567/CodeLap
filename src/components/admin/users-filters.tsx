import { Search } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ADMIN_USER_ROLE_FILTERS,
  ADMIN_USER_SORTS,
  ADMIN_USER_STATUS_FILTERS,
  type AdminUsersQuery,
} from "@/lib/validations/admin-users";

export interface UsersFiltersProps {
  locale: string;
  query: AdminUsersQuery;
}

/**
 * Users search + filters + sort (P6-02) as a plain GET form — the same
 * progressive-enhancement pattern as the catalog: works without JavaScript,
 * every field round-trips through the URL, and links are shareable.
 */
export async function UsersFilters({ locale, query }: UsersFiltersProps) {
  const t = await getTranslations({ locale, namespace: "Admin.users" });

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form
      method="get"
      action={`/${locale}/admin/users`}
      className="bg-card flex flex-wrap items-center gap-3 rounded-lg border p-4"
      data-testid="admin-users-filters"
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
        name="role"
        defaultValue={query.role ?? ""}
        aria-label={t("filterRole")}
        className={`${selectClass} w-auto`}
      >
        <option value="">{t("allRoles")}</option>
        {ADMIN_USER_ROLE_FILTERS.map((role) => (
          <option key={role} value={role}>
            {t(`roles.${role}`)}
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
        {ADMIN_USER_STATUS_FILTERS.map((status) => (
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
        {ADMIN_USER_SORTS.map((sort) => (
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
