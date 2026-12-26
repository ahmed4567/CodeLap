import { setRequestLocale } from "next-intl/server";

import { requireAuthOrRedirect } from "@/lib/guards";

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
