import { describe, expect, it } from "vitest";

import {
  AppError,
  badRequest,
  conflict,
  forbidden,
  internal,
  isAppError,
  notFound,
  rateLimited,
  unauthorized,
} from "@/lib/errors";

describe("errors", () => {
  it("maps error codes to HTTP statuses", () => {
    expect(badRequest().status).toBe(400);
    expect(unauthorized().status).toBe(401);
    expect(forbidden().status).toBe(403);
    expect(notFound().status).toBe(404);
    expect(conflict().status).toBe(409);
    expect(rateLimited().status).toBe(429);
    expect(internal().status).toBe(500);
  });

  it("is identifiable via isAppError", () => {
    expect(isAppError(new AppError("INTERNAL", "boom"))).toBe(true);
    expect(isAppError(new Error("boom"))).toBe(false);
    expect(isAppError("boom")).toBe(false);
    expect(isAppError(null)).toBe(false);
  });

  it("keeps the code on the instance", () => {
    expect(unauthorized().code).toBe("UNAUTHORIZED");
    expect(rateLimited().code).toBe("RATE_LIMITED");
  });

  it("carries optional details", () => {
    const error = badRequest("Invalid", { field: "email" });
    expect(error.details).toEqual({ field: "email" });
    expect(badRequest("Invalid").details).toBeUndefined();
  });
});
