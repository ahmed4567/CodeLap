import { describe, expect, it } from "vitest";

import {
  adminCategoriesQueryToParams,
  adminCategoryCreateSchema,
  categorySlugSchema,
  parseAdminCategoriesQuery,
} from "@/lib/validations/admin-categories";

describe("parseAdminCategoriesQuery", () => {
  it("defaults to name sort on page 1 with no search", () => {
    const query = parseAdminCategoriesQuery({});
    expect(query).toEqual({ sort: "name", page: 1 });
  });

  it("parses search, sort, and page at once", () => {
    const query = parseAdminCategoriesQuery({ q: " design ", sort: "newest", page: "2" });
    expect(query).toEqual({ q: "design", sort: "newest", page: 2 });
  });

  it("drops invalid values individually", () => {
    const query = parseAdminCategoriesQuery({ q: "cat", sort: "popular", page: "0" });
    expect(query).toEqual({ q: "cat", sort: "name", page: 1 });
  });
});

describe("adminCategoriesQueryToParams", () => {
  it("emits only set filters and non-defaults", () => {
    const params = adminCategoriesQueryToParams({ q: "ui", sort: "oldest", page: 3 });
    expect(params.toString()).toBe("q=ui&sort=oldest&page=3");
  });

  it("emits nothing for the default query", () => {
    expect(adminCategoriesQueryToParams({ sort: "name", page: 1 }).toString()).toBe("");
  });
});

describe("categorySlugSchema", () => {
  it("accepts kebab-case slugs and lowercases them", () => {
    expect(categorySlugSchema.parse("UI-UX-Design")).toBe("ui-ux-design");
    expect(categorySlugSchema.parse("data-science")).toBe("data-science");
    expect(categorySlugSchema.parse("web2")).toBe("web2");
  });

  it("rejects malformed slugs", () => {
    for (const slug of ["a", "-design", "design-", "data science", "DATA!", "x".repeat(81)]) {
      expect(categorySlugSchema.safeParse(slug).success).toBe(false);
    }
  });
});

describe("adminCategoryCreateSchema", () => {
  it("accepts a full category and coerces flags and order", () => {
    const parsed = adminCategoryCreateSchema.parse({
      name: "Design",
      slug: "design",
      description: "Creative and product design courses",
      isFeatured: "true",
      orderIndex: "3",
    });
    expect(parsed.isFeatured).toBe(true);
    expect(parsed.orderIndex).toBe(3);
    expect(parsed.description).toBe("Creative and product design courses");
  });

  it("treats an empty description as null and applies defaults", () => {
    const parsed = adminCategoryCreateSchema.parse({
      name: "Design",
      slug: "design",
      description: "",
    });
    expect(parsed.description).toBeNull();
    expect(parsed.isFeatured).toBe(false);
    expect(parsed.orderIndex).toBe(0);
  });

  it("rejects bad names, bad slugs, and out-of-range order", () => {
    expect(
      adminCategoryCreateSchema.safeParse({ name: "D", slug: "design" }).success,
    ).toBe(false);
    expect(
      adminCategoryCreateSchema.safeParse({ name: "Design", slug: "Design Space" }).success,
    ).toBe(false);
    expect(
      adminCategoryCreateSchema.safeParse({ name: "Design", slug: "design", orderIndex: 1000 })
        .success,
    ).toBe(false);
    expect(
      adminCategoryCreateSchema.safeParse({ name: "Design", slug: "design", orderIndex: -1 })
        .success,
    ).toBe(false);
  });
});
