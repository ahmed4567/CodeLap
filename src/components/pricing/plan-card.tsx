import { getTranslations } from "next-intl/server";
import { Check, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { PlanView } from "@/lib/plans";

export interface PlanCardProps {
  plan: PlanView;
  locale: string;
  /** Annual-only: percent saved vs. 12 monthly payments, computed server-side. */
  savingsPercent?: number;
  /** Annual-only: effective monthly cost, computed server-side. */
  effectiveMonthly?: string;
  /** CTA destination decided by the page from the session (guest → register). */
  ctaHref: string;
}

/** Subscription plan card for the pricing page (APP_SPEC §11.1). */
export async function PlanCard({ plan, locale, savingsPercent, effectiveMonthly, ctaHref }: PlanCardProps) {
  const t = await getTranslations({ locale, namespace: "Pricing" });

  const intervalLabel = plan.interval === "MONTHLY" ? t("intervalMonthly") : t("intervalAnnual");
  const billedLabel = plan.interval === "MONTHLY" ? t("billedMonthly") : t("billedAnnually");
  const perLabel = plan.interval === "MONTHLY" ? t("perMonth") : t("perYear");

  return (
    <Card className="h-full" data-testid={`plan-card-${plan.slug}`}>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary">{intervalLabel}</Badge>
          {savingsPercent !== undefined && savingsPercent > 0 ? (
            <Badge data-testid={`plan-savings-${plan.slug}`}>
              <Sparkles aria-hidden className="h-3.5 w-3.5" />
              {t("savePercent", { percent: savingsPercent })}
            </Badge>
          ) : null}
        </div>
        <CardTitle className="text-base leading-snug">{plan.name}</CardTitle>
        {plan.description ? (
          <p className="text-muted-foreground text-sm">{plan.description}</p>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div>
          <p className="text-3xl font-bold" data-testid={`plan-price-${plan.slug}`}>
            {plan.currency} {plan.price}
            <span className="text-muted-foreground text-base font-normal"> {perLabel}</span>
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            {billedLabel}
            {effectiveMonthly ? ` · ${t("effectiveMonthly", { price: effectiveMonthly })}` : null}
          </p>
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {plan.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2">
              <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter>
        <Button className="w-full" asChild data-testid={`plan-cta-${plan.slug}`}>
          <Link href={ctaHref}>{t("cta")}</Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
