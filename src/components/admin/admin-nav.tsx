"use client";

import { useTranslations } from "next-intl";

import { adminNav } from "@/config/admin-nav";
import { Link, usePathname } from "@/i18n/navigation";

/**
 * Admin sidebar/mobile navigation (P6-01). Client component only because the
 * active item needs the current path; the guard itself runs server-side in
 * the layout on every request.
 */
export function AdminNav({ variant = "sidebar" }: { variant?: "sidebar" | "mobile" }) {
  const t = useTranslations("Admin.nav");
  const pathname = usePathname();

  return (
    <nav
      aria-label={t("label")}
      className={
        variant === "sidebar" ? "flex flex-col gap-1" : "flex min-w-max items-center gap-1"
      }
    >
      {adminNav.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            } ${variant === "mobile" ? "whitespace-nowrap" : ""}`}
            data-testid={`admin-nav-${item.key}`}
            data-active={active ? "true" : undefined}
          >
            {t(item.key)}
          </Link>
        );
      })}
    </nav>
  );
}
