import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight } from "lucide-react";

import { UsersFilters } from "@/components/admin/users-filters";
import { UsersPagination } from "@/components/admin/users-pagination";
import { Badge } from "@/components/ui/badge";
import { initials } from "@/lib/admin-stats-math";
import { requireRoleOrRedirect } from "@/lib/guards";
import { listAdminUsers } from "@/lib/admin-users";
import { parseAdminUsersQuery } from "@/lib/validations/admin-users";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Users — Admin — CodeLap",
};

interface AdminUsersPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function roleBadgeVariant(role: string): "default" | "secondary" | "outline" {
  if (role === "ADMIN") return "default";
  if (role === "INSTRUCTOR") return "secondary";
  return "outline";
}

/**
 * Admin users list (P6-02, spec §14.2): search, role/status filters, sort,
 * pagination — all server-rendered from validated URL query params. The
 * (admin) layout guards ADMIN on every request; the page re-checks as
 * defense in depth.
 */
export default async function AdminUsersPage({ params, searchParams }: AdminUsersPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const viewer = await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.users" });

  const query = parseAdminUsersQuery(await searchParams);
  const listing = await listAdminUsers(query);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-users-title">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-users-count">
          {t("resultCount", { count: listing.total })}
        </p>
      </div>

      <UsersFilters locale={locale} query={query} />

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="admin-users-empty">
          {t("noResults")}
        </p>
      ) : (
        <div
          className="bg-card mt-6 overflow-x-auto rounded-lg border"
          data-testid="admin-users-table"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-start">
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colUser")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colRole")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colStatus")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colJoined")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colEnrollments")}
                </th>
                <th scope="col" className="px-4 py-3 text-end font-medium">
                  <span className="sr-only">{t("view")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.items.map((user) => (
                <tr key={user.id} className="border-b last:border-0" data-testid="admin-user-row">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                      >
                        {initials(user.name)}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="font-medium hover:underline"
                          data-testid={`admin-user-link-${user.email}`}
                        >
                          {user.name}
                          {user.id === viewer.id ? (
                            <span className="text-muted-foreground ms-1 text-xs">
                              ({t("you")})
                            </span>
                          ) : null}
                        </Link>
                        <span className="text-muted-foreground truncate text-xs">
                          {user.email}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={roleBadgeVariant(user.role)} data-testid="admin-user-role">
                      {t(`roles.${user.role}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {user.status === "ACTIVE" ? (
                      <Badge variant="outline" data-testid="admin-user-status">
                        {t("statuses.ACTIVE")}
                      </Badge>
                    ) : (
                      <Badge variant="destructive" data-testid="admin-user-status">
                        {t("statuses.SUSPENDED")}
                      </Badge>
                    )}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {dateFormat.format(user.createdAt)}
                  </td>
                  <td className="px-4 py-3">{user.enrollmentCount}</td>
                  <td className="px-4 py-3 text-end">
                    <Link
                      href={`/admin/users/${user.id}`}
                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
                      aria-label={`${t("view")} ${user.name}`}
                    >
                      {t("view")}
                      <ArrowRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8">
        <UsersPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </div>
  );
}
