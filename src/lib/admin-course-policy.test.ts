import { describe, expect, it } from "vitest";

import {
  allowedStatusTargets,
  canTransitionCourseStatus,
  isCourseStatus,
} from "@/lib/admin-course-policy";

describe("isCourseStatus", () => {
  it("accepts the three publication statuses", () => {
    expect(isCourseStatus("DRAFT")).toBe(true);
    expect(isCourseStatus("PUBLISHED")).toBe(true);
    expect(isCourseStatus("ARCHIVED")).toBe(true);
  });

  it("rejects anything else", () => {
    for (const value of ["FREE", "ACTIVE", "", null, undefined, 0, {}]) {
      expect(isCourseStatus(value)).toBe(false);
    }
  });
});

describe("canTransitionCourseStatus", () => {
  it("publishes a draft and un-publishes a published course", () => {
    expect(canTransitionCourseStatus("DRAFT", "PUBLISHED")).toBe(true);
    expect(canTransitionCourseStatus("PUBLISHED", "DRAFT")).toBe(true);
  });

  it("archives from any live status and restores from the archive", () => {
    expect(canTransitionCourseStatus("DRAFT", "ARCHIVED")).toBe(true);
    expect(canTransitionCourseStatus("PUBLISHED", "ARCHIVED")).toBe(true);
    expect(canTransitionCourseStatus("ARCHIVED", "DRAFT")).toBe(true);
    expect(canTransitionCourseStatus("ARCHIVED", "PUBLISHED")).toBe(true);
  });

  it("rejects same-status writes and unknown pairs", () => {
    expect(canTransitionCourseStatus("DRAFT", "DRAFT")).toBe(false);
    expect(canTransitionCourseStatus("PUBLISHED", "PUBLISHED")).toBe(false);
    expect(canTransitionCourseStatus("ARCHIVED", "ARCHIVED")).toBe(false);
  });

  it("allows both targets from every status (no dead ends)", () => {
    for (const from of ["DRAFT", "PUBLISHED", "ARCHIVED"] as const) {
      expect(allowedStatusTargets(from)).toHaveLength(2);
      expect(new Set(allowedStatusTargets(from)).has(from)).toBe(false);
    }
  });
});
