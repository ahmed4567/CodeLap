import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { unstable_cache } from "next/cache";

import { CourseCard } from "@/components/catalog/course-card";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { CatalogPagination } from "@/components/catalog/catalog-pagination";
import { getSessionUser } from "@/lib/guards";
import {
  enrolledCourseIds,
  listCategories,
  listCourses,
  type CourseListResult,
} from "@/lib/catalog";
import { parseCatalogQuery } from "@/lib/validations/catalog";

interface CoursesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Locale-aware metadata (P7-03): the root template appends “— CodeLap”;
 * canonical + hreflang alternates resolve against the root metadataBase.
 */
export async function generateMetadata({
  params,
}: Pick<CoursesPageProps, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Catalog" });
  const path = `/${locale}/courses`;
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: {
      canonical: path,
      languages: { en: "/en/courses", ar: "/ar/courses" },
    },
  };
}

const cachedListCourses = unstable_cache(
  async (queryJson: string) => listCourses(JSON.parse(queryJson)),
  ["catalog-course-list"],
  { revalidate: 60, tags: ["courses"] },
);

/** Catalog page (P2-02, P2-03): server-rendered listing, cached public content. */
export default async function CoursesPage({ params, searchParams }: CoursesPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Catalog" });

  const query = parseCatalogQuery(await searchParams);
  const [categories, result, user] = await Promise.all([
    listCategories(),
    cachedListCourses(JSON.stringify(query)),
    getSessionUser(),
  ]);

  const enrolled = user ? await enrolledCourseIds(user.id) : new Set<string>();
  const listing: CourseListResult = result;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {t("resultCount", { count: listing.total })}
        </p>
      </div>

      <CatalogFilters locale={locale} query={query} categories={categories} />

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="catalog-empty">
          {t("noResults")}
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="catalog-grid">
          {listing.items.map((course) => (
            <li key={course.id} className="h-full">
              <CourseCard course={course} enrolled={enrolled.has(course.id)} locale={locale} />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8">
        <CatalogPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </main>
  );
}
