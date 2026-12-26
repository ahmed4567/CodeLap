/**
 * Pure pricing computations for the pricing page (P5-01). No I/O — every
 * input comes from server-side database state, never from the client, and
 * the results are rendered server-side.
 */

/** Percent saved by paying the annual price instead of 12 monthly payments. */
export function annualSavingsPercent(monthlyPrice: number, annualPrice: number): number {
  if (monthlyPrice <= 0) return 0;
  const monthlyTotal = monthlyPrice * 12;
  const saved = monthlyTotal - annualPrice;
  if (saved <= 0) return 0;
  return Math.round((saved / monthlyTotal) * 100);
}

/** What the annual plan effectively costs per month, for display only. */
export function effectiveMonthlyPrice(annualPrice: number): number {
  return Math.round((annualPrice / 12) * 100) / 100;
}
