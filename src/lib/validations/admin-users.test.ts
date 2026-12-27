import { describe, expect, it } from "vitest";

import {
  ADMIN_USER_SORTS,
  adminUserUpdateSchema,
  adminUsersQueryToParams,
  isValidAdminUserStatus,
  parseAdminUsersQuery,
} from "@/lib/validations/admin-users";

describe("parseAdminUsersQuery", () => {
  it("defaults to newest sort on page 1 with no filters", () => {
    const query = parseAdminUsersQuery({});
    expect(query).toEqual({ sort: "newest", page: 1 });
  });

  it("parses search, both filters, sort, and page at once", () => {
    const query = parseAdminUsersQuery({
      q: "  admin@codelap.local ",
      role: "ADMIN",
      status: "SUSPENDED",
      sort: "name",
      page: "2",
    });
    expect(query).toEqual({
      q: "admin@codelap.local",
      role: "ADMIN",
      status: "SUSPENDED",
      sort: "name",
      page: 2,
    });
  });

  it("drops invalid values individually without losing valid filters", () => {
    const query = parseAdminUsersQuery({
      q: "student",
      role: "SUPERUSER",
      status: "BANNED",
      sort: "popularity",
      page: "0",
    });
    expect(query).toEqual({ q: "student", sort: "newest", page: 1 });
  });

  it("ignores unknown keys and takes the first value of repeated params", () => {
    const query = parseAdminUsersQuery({
      evil: "1",
      role: ["ADMIN", "STUDENT"],
    });
    expect(query).toEqual({ role: "ADMIN", sort: "newest", page: 1 });
  });

  it("drops over-long search terms and out-of-range pages individually", () => {
    const tooLong = "a".repeat(121);
    const query = parseAdminUsersQuery({ q: tooLong, page: "501" });
    // Both values fail their field validation and are dropped (the same
    // graceful-degradation contract as the catalog), so defaults apply.
    expect(query).toEqual({ sort: "newest", page: 1 });
  });
});

describe("adminUsersQueryToParams", () => {
  it("emits nothing for the default query", () => {
    expect(adminUsersQueryToParams(parseAdminUsersQuery({})).toString()).toBe("");
  });

  it("round-trips a fully filtered query through parse", () => {
    const query = parseAdminUsersQuery({
      q: "ahmed",
      role: "STUDENT",
      status: "ACTIVE",
      sort: "oldest",
      page: "4",
    });
    const params = adminUsersQueryToParams(query);
    expect(params.toString()).toBe(
      "q=ahmed&role=STUDENT&status=ACTIVE&sort=oldest&page=4",
    );
    expect(parseAdminUsersQuery(Object.fromEntries(params))).toEqual(query);
  });

  it("omits defaults (newest sort, page 1) from the URL", () => {
    const query = parseAdminUsersQuery({ role: "INSTRUCTOR" });
    expect(adminUsersQueryToParams(query).toString()).toBe("role=INSTRUCTOR");
  });
});

describe("adminUserUpdateSchema", () => {
  it("accepts a trimmed name with a valid role", () => {
    expect(
      adminUserUpdateSchema.parse({ name: "  Ahmed Ashraf  ", role: "INSTRUCTOR" }),
    ).toEqual({ name: "Ahmed Ashraf", role: "INSTRUCTOR" });
  });

  it("rejects names shorter than 2 or longer than 80 characters", () => {
    expect(adminUserUpdateSchema.safeParse({ name: "A", role: "STUDENT" }).success).toBe(
      false,
    );
    expect(
      adminUserUpdateSchema.safeParse({ name: "a".repeat(81), role: "STUDENT" }).success,
    ).toBe(false);
  });

  it("rejects roles outside the Role enum", () => {
    expect(adminUserUpdateSchema.safeParse({ name: "Ahmed", role: "OWNER" }).success).toBe(
      false,
    );
  });
});

describe("isValidAdminUserStatus", () => {
  it("accepts ACTIVE and SUSPENDED only", () => {
    expect(isValidAdminUserStatus("ACTIVE")).toBe(true);
    expect(isValidAdminUserStatus("SUSPENDED")).toBe(true);
    expect(isValidAdminUserStatus("BANNED")).toBe(false);
    expect(isValidAdminUserStatus(null)).toBe(false);
    expect(isValidAdminUserStatus({ status: "ACTIVE" })).toBe(false);
  });
});

describe("ADMIN_USER_SORTS contract", () => {
  it("exposes exactly the three list sort orders", () => {
    expect([...ADMIN_USER_SORTS]).toEqual(["newest", "oldest", "name"]);
  });
});
