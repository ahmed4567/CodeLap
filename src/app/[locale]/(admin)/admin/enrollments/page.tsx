import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight, Download, Plus } from "lucide-react";

import { EnrollmentsFilters } from "@/components/admin/enrollments-filters";
import { EnrollmentsPagination } from "@/components/admin/enrollments-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { listAdminEnrollments } from "@/lib/admin-enrollments";
import { paymentListState } from "@/lib/admin-enrollment-policy";
import { requireRoleOrRedirect } from "@/lib/guards";
import { parseAdminEnrollmentsQuery } from "@/lib/validations/admin-enrollments";

export const metadata: Metadata = {
  title: "Enrollments — Admin — CodeLap",
};

interface AdminEnrollmentsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Admin enrollments list (P6-06, spec §14.2): every course a user has — the
 * courses users "bought", since payments are collected offline (decision
 * D-01) and fulfilled by admins. Search, status/payment filters, sort, and
 * pagination all round-trip through the URL. The (admin) layout guards
 * ADMIN on every request; the page re-checks as defense in depth.
 */
export default async function AdminEnrollmentsPage({
  params,
  searchParams,
}: AdminEnrollmentsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.enrollments" });

  const query = parseAdminEnrollmentsQuery(await searchParams);
  const listing = await listAdminEnrollments(query);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  function paymentCell(item: (typeof listing.items)[number]) {
    const state = paymentListState(item.payment);
    if (state === "NONE") {
      return <span className="text-muted-foreground text-xs">—</span>;
    }
    const amount = `${item.payment?.currency ?? "USD"} ${item.payment?.amount.toFixed(2)}`;
    if (state === "REFUNDED") {
      return (
        <span className="flex flex-col">
          <s className="text-muted-foreground text-xs">{amount}</s>
          <Badge variant="destructive" className="w-fit">
            {t("payments.REFUNDED")}
          </Badge>
        </span>
      );
    }
    return (
      <span className="flex flex-col">
        <span className="font-medium">{amount}</span>
        <span className="text-muted-foreground text-xs">
          {t(`methods.${item.payment?.method}`)}
        </span>
      </span>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-enrollments-title">
            {t("title")}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-enrollments-count">
            {t("resultCount", { count: listing.total })}
          </p>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {/* Plain anchor: the export is an API route outside locale routing. */}
          <Button
            asChild
            variant="outline"
            size="sm"
            data-testid="admin-payments-export"
          >
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file-download endpoint, not a navigable page */}
            <a href="/api/admin/payments/export">
              <Download aria-hidden className="h-4 w-4" />
              {t("exportCsv")}
            </a>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            data-testid="admin-enrollments-new"
          >
            <Link href="/admin/enrollments/new">
              <Plus aria-hidden className="h-4 w-4" />
              {t("grantCourse")}
            </Link>
          </Button>
        </div>
      </div>

      <EnrollmentsFilters locale={locale} query={query} />

      {listing.items.length === 0 ? (
        <p
          className="text-muted-foreground mt-10 text-center"
          data-testid="admin-enrollments-empty"
        >
          {t("noResults")}
        </p>
      ) : (
        <div
          className="bg-card mt-6 overflow-x-auto rounded-lg border"
          data-testid="admin-enrollments-table"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/40 border-b text-start">
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colUser")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCourse")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colStatus")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colPayment")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colEnrolled")}
                </th>
                <th scope="col" className="px-4 py-3 text-end font-medium">
                  <span className="sr-only">{t("view")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b last:border-0"
                  data-testid="admin-enrollment-row"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/users/${item.userId}`}
                      className="font-medium hover:underline"
                    >
                      {item.userName}
                    </Link>
                    <span className="text-muted-foreground block truncate text-xs">
                      {item.userEmail}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/enrollments/${item.id}`}
                      className="font-medium hover:underline"
                      data-testid={`admin-enrollment-link-${item.courseSlug}`}
                    >
                      {item.courseTitle}
                    </Link>
                    {item.coursePricingModel !== "FREE" ? (
                      <span className="text-muted-foreground block text-xs">
                        {t(`pricing.${item.coursePricingModel}`)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={item.status === "COMPLETED" ? "default" : "outline"}
                      data-testid="admin-enrollment-status"
                    >
                      {t(`statuses.${item.status}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3" data-testid="admin-enrollment-payment">
                    {paymentCell(item)}
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {dateFormat.format(item.enrolledAt)}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <Link
                      href={`/admin/enrollments/${item.id}`}
                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
                      aria-label={`${t("view")} ${item.courseTitle}`}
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
        <EnrollmentsPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </div>
  );
}
