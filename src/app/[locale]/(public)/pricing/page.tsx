import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { unstable_cache } from "next/cache";

import { PlanCard } from "@/components/pricing/plan-card";
import { getSessionUser } from "@/lib/guards";
import { annualSavingsPercent, effectiveMonthlyPrice } from "@/lib/pricing";
import { listActivePlans, type PlanView } from "@/lib/plans";

/**
 * Locale-aware metadata (P7-03): the root template appends “— CodeLap”;
 * canonical + hreflang alternates resolve against the root metadataBase.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Pricing" });
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: {
      canonical: `/${locale}/pricing`,
      languages: { en: "/en/pricing", ar: "/ar/pricing" },
    },
  };
}

const cachedListActivePlans = unstable_cache(async () => listActivePlans(), ["pricing-plan-list"], {
  revalidate: 60,
  tags: ["plans"],
});

/**
 * Pricing page (P5-01): server-rendered plans straight from the database.
 * Every price on this page is read server-side; the client receives only
 * rendered output and plan slugs — never a trusted price (acceptance
 * criterion: "prices never trusted from client").
 */
export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Pricing" });

  const [plans, user] = await Promise.all([cachedListActivePlans(), getSessionUser()]);
  const listing: PlanView[] = plans;

  // Guests land on the registration step of the funnel; signed-in students
  // continue from their dashboard (checkout wiring arrives with P5-02/P5-03).
  const ctaHref = user ? "/dashboard" : "/register";

  const monthly = listing.find((plan) => plan.interval === "MONTHLY");
  const annual = listing.find((plan) => plan.interval === "ANNUAL");
  // Both numbers derive from database prices, server-side only.
  const savings =
    monthly && annual && monthly.currency === annual.currency
      ? annualSavingsPercent(Number(monthly.price), Number(annual.price))
      : 0;
  const effectiveMonthly = annual
    ? effectiveMonthlyPrice(Number(annual.price)).toFixed(2)
    : undefined;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-8 text-center">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="pricing-title">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-2xl text-sm">{t("subtitle")}</p>
      </div>

      {listing.length === 0 ? (
        <p className="text-muted-foreground py-10 text-center" data-testid="pricing-empty">
          {t("noPlans")}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" data-testid="pricing-grid">
          {listing.map((plan) => (
            <li key={plan.slug} className="h-full">
              <PlanCard
                plan={plan}
                locale={locale}
                savingsPercent={plan.interval === "ANNUAL" ? savings : undefined}
                effectiveMonthly={plan.interval === "ANNUAL" ? effectiveMonthly : undefined}
                ctaHref={ctaHref}
              />
            </li>
          ))}
        </ul>
      )}

      <p className="text-muted-foreground mt-10 text-center text-xs">{t("freeCoursesNote")}</p>
    </main>
  );
}
