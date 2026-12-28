import { describe, expect, it } from "vitest";

import {
  adminCourseCreateSchema,
  adminCoursesQueryToParams,
  courseSlugSchema,
  parseAdminCoursesQuery,
} from "@/lib/validations/admin-courses";

describe("parseAdminCoursesQuery", () => {
  it("defaults to newest sort on page 1 with no filters", () => {
    expect(parseAdminCoursesQuery({})).toEqual({ sort: "newest", page: 1 });
  });

  it("parses search, category, status, pricing, sort, and page at once", () => {
    const query = parseAdminCoursesQuery({
      q: " design ",
      category: "web-development",
      status: "PUBLISHED",
      pricing: "PREMIUM",
      sort: "title",
      page: "2",
    });
    expect(query).toEqual({
      q: "design",
      category: "web-development",
      status: "PUBLISHED",
      pricing: "PREMIUM",
      sort: "title",
      page: 2,
    });
  });

  it("drops invalid values individually", () => {
    const query = parseAdminCoursesQuery({
      q: "react",
      status: "LIVE",
      pricing: "SUBSCRIPTION",
      sort: "popular",
      page: "0",
    });
    expect(query).toEqual({ q: "react", sort: "newest", page: 1 });
  });
});

describe("adminCoursesQueryToParams", () => {
  it("emits only set filters and non-defaults", () => {
    const params = adminCoursesQueryToParams({
      q: "ui",
      category: "design",
      status: "DRAFT",
      pricing: "FREE",
      sort: "title",
      page: 3,
    });
    expect(params.toString()).toBe("q=ui&category=design&status=DRAFT&pricing=FREE&sort=title&page=3");
  });

  it("emits nothing for the default query", () => {
    expect(adminCoursesQueryToParams({ sort: "newest", page: 1 }).toString()).toBe("");
  });
});

describe("courseSlugSchema", () => {
  it("accepts kebab-case slugs and lowercases them", () => {
    expect(courseSlugSchema.parse("Advanced-React")).toBe("advanced-react");
    expect(courseSlugSchema.parse("ui-ux-design-2")).toBe("ui-ux-design-2");
  });

  it("rejects malformed slugs", () => {
    for (const slug of ["a", "-react", "react-", "next js", "REACT!", "x".repeat(121)]) {
      expect(courseSlugSchema.safeParse(slug).success).toBe(false);
    }
  });
});

describe("adminCourseCreateSchema", () => {
  const base = {
    title: "Advanced React Patterns",
    slug: "advanced-react-patterns",
    shortDescription: "Composition patterns for large React apps",
    description: "A deep, practical tour of the composition patterns that keep large React codebases maintainable.",
    objectives: "Design stable APIs\nAvoid prop drilling\n" ,
    prerequisites: "React fundamentals\nHooks basics",
    categoryId: "cat-123",
    instructorName: "Sara Hassan",
    level: "INTERMEDIATE",
    estimatedMinutes: "480",
    language: "en",
    pricingModel: "PREMIUM",
    price: "59.99",
  };

  it("accepts a full premium course and normalizes line lists", () => {
    const parsed = adminCourseCreateSchema.parse(base);
    expect(parsed.objectives).toEqual(["Design stable APIs", "Avoid prop drilling"]);
    expect(parsed.prerequisites).toEqual(["React fundamentals", "Hooks basics"]);
    expect(parsed.estimatedMinutes).toBe(480);
    expect(parsed.price).toBe(59.99);
    expect(parsed.instructorBio).toBeNull();
  });

  it("accepts a free course without a price and drops empty lines", () => {
    const parsed = adminCourseCreateSchema.parse({
      ...base,
      pricingModel: "FREE",
      price: "",
      objectives: "\n\nLearn HTML\n",
    });
    expect(parsed.price).toBeNull();
    expect(parsed.objectives).toEqual(["Learn HTML"]);
  });

  it("rejects a premium course without a price and a free course with one", () => {
    expect(
      adminCourseCreateSchema.safeParse({ ...base, price: "" }).success,
    ).toBe(false);
    expect(
      adminCourseCreateSchema.safeParse({ ...base, pricingModel: "FREE", price: "10" }).success,
    ).toBe(false);
  });

  it("rejects malformed money, bad lengths, and wrong enums", () => {
    expect(adminCourseCreateSchema.safeParse({ ...base, price: "59.999" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, price: "0" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, price: "abc" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, title: "A" }).success).toBe(false);
    expect(
      adminCourseCreateSchema.safeParse({ ...base, shortDescription: "too short" }).success,
    ).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, level: "EXPERT" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, language: "fr" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, pricingModel: "SUBSCRIPTION" }).success).toBe(false);
    expect(adminCourseCreateSchema.safeParse({ ...base, estimatedMinutes: "0" }).success).toBe(false);
    expect(
      adminCourseCreateSchema.safeParse({ ...base, categoryId: "" }).success,
    ).toBe(false);
  });

  it("caps the objective/prerequisite list at 12 items", () => {
    const thirteen = Array.from({ length: 13 }, (_, i) => `Skill number ${i + 1}`).join("\n");
    expect(
      adminCourseCreateSchema.safeParse({ ...base, objectives: thirteen }).success,
    ).toBe(false);
  });
});
