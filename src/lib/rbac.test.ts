import { describe, expect, it } from "vitest";

import {
  hasPermission,
  isRole,
  PERMISSIONS,
  roleAtLeast,
} from "@/lib/rbac";

describe("rbac", () => {
  it("grants students the learning permissions", () => {
    expect(hasPermission("STUDENT", "catalog:read")).toBe(true);
    expect(hasPermission("STUDENT", "lesson:read")).toBe(true);
    expect(hasPermission("STUDENT", "progress:write")).toBe(true);
    expect(hasPermission("STUDENT", "quiz:attempt")).toBe(true);
    expect(hasPermission("STUDENT", "review:write")).toBe(true);
    expect(hasPermission("STUDENT", "profile:manage")).toBe(true);
  });

  it("denies students administrative permissions", () => {
    expect(hasPermission("STUDENT", "course:manage")).toBe(false);
    expect(hasPermission("STUDENT", "user:manage")).toBe(false);
    expect(hasPermission("STUDENT", "financials:read")).toBe(false);
  });

  it("grants admins every permission", () => {
    for (const permission of PERMISSIONS) {
      expect(hasPermission("ADMIN", permission)).toBe(true);
    }
  });

  it("validates role values", () => {
    expect(isRole("ADMIN")).toBe(true);
    expect(isRole("SUPERADMIN")).toBe(false);
    expect(isRole(42)).toBe(false);
    expect(isRole(null)).toBe(false);
  });

  it("respects the role hierarchy", () => {
    expect(roleAtLeast("ADMIN", "STUDENT")).toBe(true);
    expect(roleAtLeast("INSTRUCTOR", "STUDENT")).toBe(true);
    expect(roleAtLeast("STUDENT", "INSTRUCTOR")).toBe(false);
    expect(roleAtLeast("STUDENT", "ADMIN")).toBe(false);
  });
});
