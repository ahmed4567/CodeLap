import { describe, expect, it } from "vitest";

import {
  isAssignableRole,
  isSelfTarget,
  lastAdminViolation,
} from "@/lib/admin-user-policy";

describe("isSelfTarget", () => {
  it("matches only the exact same user id", () => {
    expect(isSelfTarget("u1", "u1")).toBe(true);
    expect(isSelfTarget("u1", "u2")).toBe(false);
    expect(isSelfTarget("u1", "")).toBe(false);
  });
});

describe("lastAdminViolation", () => {
  const activeAdmin = { role: "ADMIN" as const, status: "ACTIVE" as const };

  it("allows demotion when other active admins remain", () => {
    expect(lastAdminViolation(activeAdmin, { role: "STUDENT" }, 1)).toBe(false);
    expect(lastAdminViolation(activeAdmin, { role: "INSTRUCTOR" }, 3)).toBe(false);
  });

  it("rejects demotion of the only active admin", () => {
    expect(lastAdminViolation(activeAdmin, { role: "STUDENT" }, 0)).toBe(true);
    expect(lastAdminViolation(activeAdmin, { role: "INSTRUCTOR" }, 0)).toBe(true);
  });

  it("rejects suspending the only active admin", () => {
    expect(lastAdminViolation(activeAdmin, { status: "SUSPENDED" }, 0)).toBe(true);
  });

  it("allows suspending an admin when another active admin exists", () => {
    expect(lastAdminViolation(activeAdmin, { status: "SUSPENDED" }, 2)).toBe(false);
  });

  it("allows restoring a suspended admin (the count only grows)", () => {
    const suspendedAdmin = { role: "ADMIN" as const, status: "SUSPENDED" as const };
    expect(lastAdminViolation(suspendedAdmin, { status: "ACTIVE" }, 0)).toBe(false);
  });

  it("allows no-op changes on the last admin (nothing changes)", () => {
    expect(lastAdminViolation(activeAdmin, {}, 0)).toBe(false);
    expect(
      lastAdminViolation(activeAdmin, { role: "ADMIN", status: "ACTIVE" }, 0),
    ).toBe(false);
  });

  it("allows changing non-admins freely when another active admin exists", () => {
    const student = { role: "STUDENT" as const, status: "ACTIVE" as const };
    expect(lastAdminViolation(student, { role: "INSTRUCTOR" }, 1)).toBe(false);
    expect(lastAdminViolation(student, { status: "SUSPENDED" }, 1)).toBe(false);
  });

  it("flags any change that would leave zero active admins, whoever the target", () => {
    // Callers only consult the guard for targets that are currently admins,
    // but the invariant itself is about the platform: with no other active
    // admins, a change that does not end with an active admin is a violation.
    const student = { role: "STUDENT" as const, status: "ACTIVE" as const };
    expect(lastAdminViolation(student, { role: "INSTRUCTOR" }, 0)).toBe(true);
  });

  it("handles combined role+status changes against the final state", () => {
    // Promote a suspended student all the way to an ACTIVE admin → they become
    // the one active admin; allowed even with zero others.
    const suspendedStudent = { role: "STUDENT" as const, status: "SUSPENDED" as const };
    expect(lastAdminViolation(suspendedStudent, { role: "ADMIN", status: "ACTIVE" }, 0)).toBe(
      false,
    );
    // Demote + suspend the last active admin in one shot → rejected.
    expect(
      lastAdminViolation({ role: "ADMIN", status: "ACTIVE" }, { role: "STUDENT", status: "SUSPENDED" }, 0),
    ).toBe(true);
    // Admin stays admin and active (a pure rename) → never a violation.
    expect(
      lastAdminViolation({ role: "ADMIN", status: "ACTIVE" }, { role: "ADMIN", status: "ACTIVE" }, 0),
    ).toBe(false);
  });
});

describe("isAssignableRole", () => {
  it("accepts the three Role values and nothing else", () => {
    expect(isAssignableRole("STUDENT")).toBe(true);
    expect(isAssignableRole("INSTRUCTOR")).toBe(true);
    expect(isAssignableRole("ADMIN")).toBe(true);
    expect(isAssignableRole("MODERATOR")).toBe(false);
    expect(isAssignableRole(42)).toBe(false);
    expect(isAssignableRole(null)).toBe(false);
  });
});
