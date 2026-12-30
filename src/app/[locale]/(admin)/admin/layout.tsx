import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { signOutAction } from "@/actions/auth";
import { AdminNav } from "@/components/admin/admin-nav";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { initials } from "@/lib/admin-stats-math";
import { requireRoleOrRedirect } from "@/lib/guards";

/** Private area: never indexed (P7-03). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Admin area layout (P6-01): ADMIN-only — the guard rejects guests and every
 * role below ADMIN on the server before any admin content renders. Shell
 * follows the admin dashboard reference: sidebar navigation (top on mobile),
 * sticky top bar with locale switcher, site link, and sign-out.
 */
export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin" });

  return (
    <div className="bg-muted/40 min-h-dvh">
      <div className="mx-auto flex w-full max-w-[1400px]">
        <aside
          className="bg-card sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e lg:flex"
          data-testid="admin-sidebar"
        >
          <div className="flex h-16 items-center border-b px-5">
            <Link href="/admin" className="font-heading text-lg font-bold tracking-tight">
              {t("brand")}
              <span className="text-primary">.</span>
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-3">
            <AdminNav />
          </div>

          <div className="border-t p-3">
            <Link
              href="/"
              className="text-muted-foreground hover:bg-muted hover:text-foreground flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors"
            >
              {t("viewSite")}
            </Link>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="bg-card/80 sticky top-0 z-30 border-b backdrop-blur">
            <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
              <Link
                href="/admin"
                className="font-heading text-lg font-bold tracking-tight lg:hidden"
              >
                {t("brand")}
                <span className="text-primary">.</span>
              </Link>

              <div className="ms-auto flex items-center gap-2">
                <span
                  aria-hidden
                  className="bg-primary/10 text-primary hidden size-8 items-center justify-center rounded-full text-xs font-semibold sm:flex"
                >
                  {initials(user.name ?? "")}
                </span>
                <span className="text-muted-foreground hidden max-w-40 truncate text-sm font-medium md:inline">
                  {user.name}
                </span>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/">{t("viewSite")}</Link>
                </Button>
                <LocaleSwitcher />
                <form action={signOutAction}>
                  <Button type="submit" variant="outline" size="sm">
                    {t("signOut")}
                  </Button>
                </form>
              </div>
            </div>

            <div className="border-t px-3 py-2 lg:hidden">
              <AdminNav variant="mobile" />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8" data-testid="admin-main">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
