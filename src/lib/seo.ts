import type { MetadataRoute } from "next";

/**
 * Pure SEO builders (P7-03). Everything is passed in — no DB, no env
 * validation — so the functions stay unit-testable and build-safe
 * (the PR #13 constraint: importing a module must never throw when
 * environment variables are absent).
 */

export const SITE_URL_FALLBACK = "http://localhost:3000";

export const LOCALES = ["en", "ar"] as const;

/** Canonical site origin: NEXT_PUBLIC_APP_URL when set, localhost otherwise. */
export function siteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL ?? SITE_URL_FALLBACK).trim();
  return raw.replace(/\/+$/, "");
}

/** Locale-prefixed path, e.g. localizedPath("en", "/courses") → "/en/courses". */
export function localizedPath(locale: string, path: string): string {
  const suffix = path === "" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `/${locale}${suffix}`;
}

// ---------------------------------------------------------------------------
// JSON-LD structured data
// ---------------------------------------------------------------------------

export function organizationJsonLd(appUrl: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "CodeLap",
    url: appUrl,
    description:
      "Online learning platform with expert-led courses, quizzes, and verifiable certificates.",
  };
}

export function websiteJsonLd(appUrl: string, locale: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "CodeLap",
    url: `${appUrl}/${locale}`,
    inLanguage: locale,
  };
}

export interface CourseJsonLdInput {
  slug: string;
  title: string;
  shortDescription: string;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  price: string | null;
  currency: string | null;
  language: string;
}

export function courseJsonLd(
  course: CourseJsonLdInput,
  appUrl: string,
  locale: string,
): Record<string, unknown> {
  const offer: Record<string, unknown> =
    course.pricingModel === "FREE"
      ? { "@type": "Offer", price: "0", priceCurrency: course.currency ?? "USD" }
      : course.price !== null
        ? { "@type": "Offer", price: course.price, priceCurrency: course.currency ?? "USD" }
        : { "@type": "Offer", category: "Subscription" };

  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.shortDescription,
    url: `${appUrl}/${locale}/courses/${course.slug}`,
    inLanguage: course.language,
    provider: { "@type": "Organization", name: "CodeLap", sameAs: appUrl },
    offers: offer,
  };
}

// ---------------------------------------------------------------------------
// robots.txt (P7-03). Authenticated and private areas carry locale prefixes
// in their URLs (e.g. /en/admin/users), so the rules use wildcard segments.
// ---------------------------------------------------------------------------

const PRIVATE_PATHS = [
  "/api/",
  "/*/admin",
  "/*/learn",
  "/*/dashboard",
  "/*/notifications",
  "/*/login",
  "/*/register",
  "/*/forgot-password",
  "/*/reset-password",
] as const;

export function buildRobots(appUrl: string): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...PRIVATE_PATHS],
    },
    sitemap: `${appUrl}/sitemap.xml`,
  };
}

// ---------------------------------------------------------------------------
// sitemap.xml (P7-03): static public routes in both locales + every PUBLISHED
// course details page, each entry carrying hreflang alternates.
// ---------------------------------------------------------------------------

export interface SitemapCourseRef {
  slug: string;
  updatedAt: Date | null;
}

const STATIC_ROUTES: ReadonlyArray<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/courses", changeFrequency: "daily", priority: 0.9 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.5 },
];

function languagesFor(appUrl: string, path: string): Record<string, string> {
  return {
    en: `${appUrl}/en${path === "" ? "" : path}`,
    ar: `${appUrl}/ar${path === "" ? "" : path}`,
  };
}

export function buildSitemap(
  appUrl: string,
  courses: SitemapCourseRef[],
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];

  for (const locale of LOCALES) {
    for (const route of STATIC_ROUTES) {
      entries.push({
        url: `${appUrl}/${locale}${route.path === "" ? "" : route.path}`,
        lastModified: new Date(),
        changeFrequency: route.changeFrequency,
        priority: route.priority,
        alternates: { languages: languagesFor(appUrl, route.path) },
      });
    }
  }

  for (const course of courses) {
    for (const locale of LOCALES) {
      entries.push({
        url: `${appUrl}/${locale}/courses/${course.slug}`,
        ...(course.updatedAt ? { lastModified: course.updatedAt } : {}),
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: languagesFor(appUrl, `/courses/${course.slug}`) },
      });
    }
  }

  return entries;
}

/**
 * Serialize JSON-LD for a <script type="application/ld+json"> block.
 * `</script`-style sequences and other angle brackets are escaped so the
 * payload can never break out of the script element.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
