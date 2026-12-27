/**
 * Default subscription plan content for development and staging demos
 * (task P5-01).
 *
 * `prisma/seed.ts` turns this data into database rows keyed on the stable
 * `slug` (`plus-monthly`, `plus-annual`) so seeding is idempotent: re-running
 * `npm run db:seed` refreshes the two plans in place. Plans are
 * administrator-managed platform data — the seed never deletes plan rows it
 * does not know about (unlike demo catalog rows) so custom plans survive.
 *
 * Prices are the server-side source of truth for everything downstream
 * (pricing page, and the future checkout of P5-02/P5-03): the client only
 * ever sees rendered output and plan slugs, never a trusted price input.
 */

export type DemoPlanInterval = "MONTHLY" | "ANNUAL";

export interface DemoPlan {
  slug: string;
  name: string;
  description?: string;
  interval: DemoPlanInterval;
  /** Price charged once per interval, in `currency` units. */
  price: number;
  currency: string;
  features: string[];
  isActive: boolean;
  orderIndex: number;
}

export const demoPlans: DemoPlan[] = [
  {
    slug: "plus-monthly",
    name: "CodeLap Plus",
    description: "All-access subscription, billed month to month.",
    interval: "MONTHLY",
    price: 9.99,
    currency: "USD",
    features: [
      "Access to every subscription-eligible course",
      "Progress tracking and certificates",
      "Quiz attempts with instant feedback",
      "Bookmarks and personal notes",
      "Cancel anytime",
    ],
    isActive: true,
    orderIndex: 1,
  },
  {
    slug: "plus-annual",
    name: "CodeLap Plus",
    description: "All-access subscription, billed once per year.",
    interval: "ANNUAL",
    price: 89.99,
    currency: "USD",
    features: [
      "Everything in the monthly plan",
      "Two months free compared to paying monthly",
      "Priority support",
    ],
    isActive: true,
    orderIndex: 2,
  },
];

export const DEMO_PLAN_SLUGS = demoPlans.map((plan) => plan.slug);
