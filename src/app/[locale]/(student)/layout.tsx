import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

import { requireAuthOrRedirect } from "@/lib/guards";

/** Private area: never indexed (P7-03). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Protected student area (P3-01): guests are redirected to the sign-in
 * page; the guard runs server-side on every request.
 */
export default async function StudentLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthOrRedirect();

  return <div className="flex min-h-dvh flex-col">{children}</div>;
}
