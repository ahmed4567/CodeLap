import "server-only";

import { db } from "@/lib/db";

/**
 * Subscription plan data layer (P5-01). All queries are read-only and
 * server-side; prices come from the database only — the client never
 * supplies a price (acceptance criterion: "prices never trusted from
 * client").
 */

export type PlanIntervalView = "MONTHLY" | "ANNUAL";

export interface PlanView {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  interval: PlanIntervalView;
  /** Decimal serialized as string — formatting happens server-side. */
  price: string;
  currency: string;
  features: string[];
  orderIndex: number;
}

/** Active subscription plans ordered for the pricing page. */
export async function listActivePlans(): Promise<PlanView[]> {
  const rows = await db.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: [{ orderIndex: "asc" }, { slug: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      interval: true,
      price: true,
      currency: true,
      features: true,
      orderIndex: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    interval: row.interval,
    price: String(row.price),
    currency: row.currency,
    features: row.features,
    orderIndex: row.orderIndex,
  }));
}
