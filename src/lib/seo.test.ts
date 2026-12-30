import { describe, expect, it } from "vitest";

import {
  buildRobots,
  buildSitemap,
  courseJsonLd,
  localizedPath,
  organizationJsonLd,
  serializeJsonLd,
  siteUrl,
  websiteJsonLd,
} from "@/lib/seo";

describe("seo siteUrl", () => {
  it("falls back to localhost when NEXT_PUBLIC_APP_URL is unset", () => {
    const original = process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    try {
      expect(siteUrl()).toBe("http://localhost:3000");
    } finally {
      if (original !== undefined) process.env.NEXT_PUBLIC_APP_URL = original;
    }
  });

  it("strips trailing slashes from the configured origin", () => {
    const original = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://codelap.example.com///";
    try {
      expect(siteUrl()).toBe("https://codelap.example.com");
    } finally {
      if (original !== undefined) process.env.NEXT_PUBLIC_APP_URL = original;
      else delete process.env.NEXT_PUBLIC_APP_URL;
    }
  });
});

describe("seo localizedPath", () => {
  it("prefixes a locale and keeps the path shape", () => {
    expect(localizedPath("en", "/courses")).toBe("/en/courses");
    expect(localizedPath("ar", "")).toBe("/ar");
    expect(localizedPath("en", "courses")).toBe("/en/courses");
  });
});

describe("seo jsonLd builders", () => {
  const appUrl = "https://codelap.example.com";

  it("organization exposes name and url", () => {
    const org = organizationJsonLd(appUrl);
    expect(org["@type"]).toBe("Organization");
    expect(org.name).toBe("CodeLap");
    expect(org.url).toBe(appUrl);
  });

  it("website carries the locale and localized url", () => {
    const site = websiteJsonLd(appUrl, "ar");
    expect(site["@type"]).toBe("WebSite");
    expect(site.url).toBe(`${appUrl}/ar`);
    expect(site.inLanguage).toBe("ar");
  });

  it("free courses offer price 0", () => {
    const data = courseJsonLd(
      {
        slug: "intro-web",
        title: "Intro to Web",
        shortDescription: "Learn the web",
        pricingModel: "FREE",
        price: null,
        currency: null,
        language: "en",
      },
      appUrl,
      "en",
    );
    expect(data["@type"]).toBe("Course");
    expect(data.url).toBe(`${appUrl}/en/courses/intro-web`);
    expect(data.offers).toMatchObject({ price: "0", priceCurrency: "USD" });
  });

  it("premium courses expose the stored price and currency", () => {
    const data = courseJsonLd(
      {
        slug: "uiux",
        title: "UI/UX",
        shortDescription: "Design",
        pricingModel: "PREMIUM",
        price: "49.00",
        currency: "USD",
        language: "en",
      },
      appUrl,
      "en",
    );
    expect(data.offers).toMatchObject({ price: "49.00", priceCurrency: "USD" });
    expect(data.provider).toMatchObject({ name: "CodeLap", sameAs: appUrl });
  });

  it("subscription courses without a price emit a category-only offer", () => {
    const data = courseJsonLd(
      {
        slug: "sub-course",
        title: "Sub",
        shortDescription: "Subscription",
        pricingModel: "SUBSCRIPTION",
        price: null,
        currency: null,
        language: "en",
      },
      appUrl,
      "en",
    );
    expect(data.offers).toMatchObject({ category: "Subscription" });
    expect(data.offers).not.toHaveProperty("price");
  });
});

describe("seo serializeJsonLd", () => {
  it("escapes angle brackets so payloads cannot break out of the script element", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c");
    // Round-trips after unescaping.
    expect(JSON.parse(serialized.replace(/\\u003c/g, "<")).name).toContain("</script>");
  });
});

describe("seo buildRobots", () => {
  it("allows the site, disallows private areas (locale-prefixed), points at the sitemap", () => {
    const robots = buildRobots("https://codelap.example.com");
    expect(robots.rules).toMatchObject({ userAgent: "*" });
    const rules = robots.rules as { allow: string; disallow: string[] };
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(
      expect.arrayContaining([
        "/api/",
        "/*/admin",
        "/*/learn",
        "/*/dashboard",
        "/*/notifications",
        "/*/login",
        "/*/register",
        "/*/forgot-password",
        "/*/reset-password",
      ]),
    );
    expect(robots.sitemap).toBe("https://codelap.example.com/sitemap.xml");
  });
});

describe("seo buildSitemap", () => {
  const appUrl = "https://codelap.example.com";

  it("emits both locales for every static route with hreflang alternates", () => {
    const entries = buildSitemap(appUrl, []);
    const urls = entries.map((entry) => entry.url);
    expect(urls).toContain(`${appUrl}/en`);
    expect(urls).toContain(`${appUrl}/ar`);
    expect(urls).toContain(`${appUrl}/en/courses`);
    expect(urls).toContain(`${appUrl}/ar/courses`);
    expect(urls).toContain(`${appUrl}/en/pricing`);
    expect(urls).toContain(`${appUrl}/ar/pricing`);
    for (const entry of entries) {
      expect(entry.alternates?.languages).toMatchObject({
        en: expect.stringContaining(`${appUrl}/en`),
        ar: expect.stringContaining(`${appUrl}/ar`),
      });
    }
  });

  it("emits course detail URLs with lastModified when known", () => {
    const updated = new Date("2026-12-01T00:00:00Z");
    const entries = buildSitemap(appUrl, [
      { slug: "uiux", updatedAt: updated },
      { slug: "web-basics", updatedAt: null },
    ]);
    const uiuxEn = entries.find((entry) => entry.url === `${appUrl}/en/courses/uiux`);
    expect(uiuxEn?.lastModified).toBeInstanceOf(Date);
    expect(uiuxEn?.priority).toBe(0.8);
    const webBasicsAr = entries.find((entry) => entry.url === `${appUrl}/ar/courses/web-basics`);
    expect(webBasicsAr).toBeDefined();
    expect(webBasicsAr?.lastModified).toBeUndefined();
  });
});
