import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";

import { db } from "@/lib/db";
import { buildSitemap, siteUrl, type SitemapCourseRef } from "@/lib/seo";

/**
 * sitemap.xml (P7-03). Dynamic on purpose: the course URLs come from the
 * database, and keeping this route out of the static build preserves the
 * PR #13 constraint — `next build` must stay green in environments without
 * runtime secrets. The database read itself is cached (hourly, tagged
 * `courses`) so requests stay cheap.
 */
export const dynamic = "force-dynamic";

const cachedCourseRefs = unstable_cache(
  async () =>
    db.course.findMany({
      where: { status: "PUBLISHED" },
      select: { slug: true, updatedAt: true },
    }),
  ["sitemap-course-refs"],
  { revalidate: 3600, tags: ["courses"] },
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const appUrl = siteUrl();
  const rows = await cachedCourseRefs();
  const courses: SitemapCourseRef[] = rows.map((row) => ({
    slug: row.slug,
    updatedAt: row.updatedAt,
  }));
  return buildSitemap(appUrl, courses);
}
