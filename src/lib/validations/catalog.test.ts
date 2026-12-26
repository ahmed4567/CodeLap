import { describe, expect, it } from "vitest";

import {
  CATALOG_SORTS,
  DURATION_BUCKET_MINUTES,
  catalogQueryToParams,
  parseCatalogQuery,
} from "@/lib/validations/catalog";

describe("parseCatalogQuery", () => {
  it("defaults to the recommended sort on page 1 with no filters", () => {
    const query = parseCatalogQuery({});
    expect(query).toEqual({ sort: "recommended", page: 1 });
  });

  it("parses every supported filter at once", () => {
    const query = parseCatalogQuery({
      q: "  python ",
      category: "data-science",
      level: "INTERMEDIATE",
      duration: "medium",
      rating: "4",
      price: "paid",
      language: "en",
      sort: "newest",
      page: "3",
    });
    expect(query).toEqual({
      q: "python",
      category: "data-science",
      level: "INTERMEDIATE",
      duration: "medium",
      rating: 4,
      price: "paid",
      language: "en",
      sort: "newest",
      page: 3,
    });
  });

  it("drops invalid values individually without losing valid filters", () => {
    const query = parseCatalogQuery({
      q: "design",
      level: "NOT_A_LEVEL",
      rating: "abc",
      duration: "centuries",
      price: "expensive",
      sort: "random",
      page: "-2",
    });
    expect(query.q).toBe("design");
    expect(query.level).toBeUndefined();
    expect(query.rating).toBeUndefined();
    expect(query.duration).toBeUndefined();
    expect(query.price).toBeUndefined();
    expect(query.sort).toBe("recommended");
    expect(query.page).toBe(1);
  });

  it("ignores unknown parameters", () => {
    const query = parseCatalogQuery({ inject: "<script>", admin: "true" });
    expect(query).toEqual({ sort: "recommended", page: 1 });
  });

  it("takes the first value of repeated parameters", () => {
    const query = parseCatalogQuery({ category: ["design", "marketing"] });
    expect(query.category).toBe("design");
  });

  it("caps runaway page numbers and clamps rating bounds", () => {
    const query = parseCatalogQuery({ page: "999999", rating: "9" });
    expect(query.page).toBe(1);
    expect(query.rating).toBeUndefined();
  });

  it("caps search length to 120 characters", () => {
    const query = parseCatalogQuery({ q: "x".repeat(200) });
    expect(query.q).toBeUndefined();
  });
});

describe("catalogQueryToParams", () => {
  it("emits an empty query string for the default view", () => {
    const params = catalogQueryToParams(parseCatalogQuery({}));
    expect(params.toString()).toBe("");
  });

  it("round-trips a fully filtered query", () => {
    const input = {
      q: "web",
      category: "programming",
      level: "BEGINNER",
      duration: "short",
      rating: 4,
      price: "free",
      language: "en",
      sort: "popular",
      page: 2,
    } as const;
    const query = parseCatalogQuery(input);
    const params = catalogQueryToParams(query);
    expect(params.toString()).toBe(
      "q=web&category=programming&level=BEGINNER&duration=short&rating=4&price=free&language=en&sort=popular&page=2",
    );
    // Symmetry: parsing the emitted string returns the same query.
    expect(parseCatalogQuery(Object.fromEntries(params))).toEqual(query);
  });
});

describe("catalog constants", () => {
  it("defines duration buckets that tile without overlap", () => {
    expect(DURATION_BUCKET_MINUTES.short).toEqual({ min: 0, max: 180 });
    expect(DURATION_BUCKET_MINUTES.medium).toEqual({ min: 180, max: 360 });
    expect(DURATION_BUCKET_MINUTES.long).toEqual({ min: 360, max: Number.MAX_SAFE_INTEGER });
  });

  it("keeps the spec sort orders", () => {
    expect(CATALOG_SORTS).toContain("popular");
    expect(CATALOG_SORTS).toContain("rating");
    expect(CATALOG_SORTS).toContain("newest");
    expect(CATALOG_SORTS).toContain("recommended");
    expect(CATALOG_SORTS).toContain("price-asc");
  });
});
