import { getTranslations } from "next-intl/server";
import { footerLinks } from "@/config/nav";
import { Link } from "@/i18n/navigation";

export async function SiteFooter() {
  const t = await getTranslations();

  return (
    <footer className="bg-muted/30 border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-semibold">{t("Common.appName")}</p>
          <p className="text-muted-foreground mt-1 text-sm">{t("Footer.tagline")}</p>
        </div>
        <nav aria-label={t("Footer.links")} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {footerLinks.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="text-muted-foreground hover:text-foreground"
            >
              {t(`Footer.${item.key}`)}
            </Link>
          ))}
        </nav>
      </div>
      <div className="text-muted-foreground border-t py-4 text-center text-xs">
        © {new Date().getFullYear()} {t("Common.appName")}. {t("Footer.rights")}
      </div>
    </footer>
  );
}
