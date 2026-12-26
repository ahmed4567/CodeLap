import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { getSessionUser } from "@/lib/guards";
import { getMyCourses, getWishlist } from "@/lib/learning";
import { MyCoursesTabs } from "@/components/student/my-courses-tabs";

export const metadata: Metadata = {
  title: "My Courses — CodeLap",
};

/** My Courses page (P3-05): all / in progress / completed / saved tabs. */
export default async function MyCoursesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Student" });

  const user = await getSessionUser();
  const [courses, wishlist] = await Promise.all([
    getMyCourses(user!.id),
    getWishlist(user!.id),
  ]);

  const { tab } = await searchParams;
  const activeTab =
    typeof tab === "string" && ["all", "in-progress", "completed", "saved"].includes(tab)
      ? tab
      : "all";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="mb-6 text-2xl font-bold sm:text-3xl" data-testid="my-courses-title">
        {t("myCoursesTitle")}
      </h1>
      <MyCoursesTabs
        courses={courses}
        wishlist={wishlist.map((w) => w.course)}
        activeTab={activeTab}
        locale={locale}
      />
    </main>
  );
}
