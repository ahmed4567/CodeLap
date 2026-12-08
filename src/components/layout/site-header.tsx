import { getTranslations } from "next-intl/server";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Button } from "@/components/ui/button";
import { mainNav } from "@/config/nav";
import { Link } from "@/i18n/navigation";

export async function SiteHeader() {
  const t = await getTranslations();

  return (
    <header className="bg-background/90 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <MobileNav />
        <Link href="/" className="text-lg font-semibold tracking-tight">
          {t("Common.appName")}
        </Link>

        <nav aria-label={t("Nav.main")} className="ms-6 hidden items-center gap-1 md:flex">
          {mainNav.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="text-muted-foreground hover:text-foreground rounded-md px-3 py-2 text-sm font-medium transition-colors"
            >
              {t(`Nav.${item.key}`)}
            </Link>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <LocaleSwitcher />
          <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
            <Link href="/login">{t("Nav.login")}</Link>
          </Button>
          <Button asChild size="sm" className="hidden md:inline-flex">
            <Link href="/register">{t("Nav.signUp")}</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
