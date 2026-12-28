import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight, Plus } from "lucide-react";

import { CategoriesFilters } from "@/components/admin/categories-filters";
import { CategoriesPagination } from "@/components/admin/categories-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listAdminCategories } from "@/lib/admin-categories";
import { requireRoleOrRedirect } from "@/lib/guards";
import { parseAdminCategoriesQuery } from "@/lib/validations/admin-categories";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Categories — Admin — CodeLap",
};

interface AdminCategoriesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Admin categories list (P6-03, spec §14.4): search, sort, pagination — all
 * server-rendered from validated URL query params. The (admin) layout
 * guards ADMIN on every request; the page re-checks as defense in depth.
 */
export default async function AdminCategoriesPage({
  params,
  searchParams,
}: AdminCategoriesPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.categories" });

  const query = parseAdminCategoriesQuery(await searchParams);
  const listing = await listAdminCategories(query);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-categories-title">
            {t("title")}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-categories-count">
            {t("resultCount", { count: listing.total })}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/categories/new" data-testid="admin-categories-new">
            <Plus aria-hidden className="h-4 w-4" />
            {t("newCategory")}
          </Link>
        </Button>
      </div>

      <CategoriesFilters locale={locale} query={query} />

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="admin-categories-empty">
          {t("noResults")}
        </p>
      ) : (
        <div
          className="bg-card mt-6 overflow-x-auto rounded-lg border"
          data-testid="admin-categories-table"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-start">
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCategory")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colFeatured")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colOrder")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCourses")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCreated")}
                </th>
                <th scope="col" className="px-4 py-3 text-end font-medium">
                  <span className="sr-only">{t("view")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.items.map((category) => (
                <tr
                  key={category.id}
                  className="border-b last:border-0"
                  data-testid="admin-category-row"
                >
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 flex-col">
                      <Link
                        href={`/admin/categories/${category.id}`}
                        className="font-medium hover:underline"
                        data-testid={`admin-category-link-${category.slug}`}
                      >
                        {category.name}
                      </Link>
                      <span className="text-muted-foreground truncate text-xs">
                        /{category.slug}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {category.isFeatured ? (
                      <Badge variant="secondary" data-testid="admin-category-featured">
                        {t("featured")}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground text-xs">—</span>
                    )}
                  </td>
                  <td className="text-muted-foreground px-4 py-3">{category.orderIndex}</td>
                  <td className="px-4 py-3" data-testid="admin-category-courses">
                    {category.courseCount}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {dateFormat.format(category.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <Link
                      href={`/admin/categories/${category.id}`}
                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
                      aria-label={`${t("view")} ${category.name}`}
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
        <CategoriesPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </div>
  );
}
