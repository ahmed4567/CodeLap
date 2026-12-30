import type { Metadata } from "next";
import { Geist, IBM_Plex_Sans_Arabic } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { siteUrl } from "@/lib/seo";
import "../globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-latin" });
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

/**
 * Site-wide metadata (P7-03): locale-aware default title + description,
 * title template every page inherits, Open Graph / Twitter card defaults,
 * and hreflang alternates for en/ar. `metadataBase` comes from
 * NEXT_PUBLIC_APP_URL (build-time inlined, localhost fallback) so relative
 * canonical/OG URLs resolve correctly — and nothing throws at build time
 * when environment variables are absent (PR #13 constraint).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const appUrl = siteUrl();

  return {
    metadataBase: new URL(appUrl),
    title: {
      default: t("defaultTitle"),
      template: "%s — CodeLap",
    },
    description: t("description"),
    applicationName: "CodeLap",
    alternates: {
      languages: {
        en: `${appUrl}/en`,
        ar: `${appUrl}/ar`,
      },
    },
    openGraph: {
      type: "website",
      siteName: "CodeLap",
      title: t("defaultTitle"),
      description: t("description"),
      locale: locale === "ar" ? "ar_EG" : "en_US",
    },
    twitter: {
      card: "summary",
      title: t("defaultTitle"),
      description: t("description"),
    },
    robots: { index: true, follow: true },
  };
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body className={`${geist.variable} ${plexArabic.variable} antialiased`}>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
