import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getEnv } from "@/lib/env";

/**
 * Lazy environment validation (PR #13 / Vercel build fix).
 *
 * The contract this suite pins down:
 * 1. Importing the module never validates anything — `next build` imports
 *    route/page modules during page-data collection and must not need
 *    runtime secrets (the failure mode behind every red Vercel deployment
 *    since PR #1).
 * 2. The first `getEnv()` call fails fast with the exact same error as the
 *    old module-scope throw, listing the offending fields.
 * 3. A successful parse is cached for the process lifetime.
 *
 * Order matters within this file (module-level cache): the success case
 * runs last so the cache assertions see a populated state.
 */
describe("env (lazy validation)", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    // Deterministic regardless of the ambient process environment.
    delete process.env.DATABASE_URL;
    delete process.env.DIRECT_URL;
    delete process.env.AUTH_SECRET;
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("module import does not validate (import-time safety is structural)", () => {
    // This test file imports the module with none of the required
    // variables stubbed; reaching this assertion proves module evaluation
    // never touched process.env validation.
    expect(typeof getEnv).toBe("function");
  });

  it("fails fast on first call when required variables are missing", () => {
    expect(() => getEnv()).toThrowError(
      "Invalid or missing environment variables: DATABASE_URL, DIRECT_URL, AUTH_SECRET, NEXT_PUBLIC_APP_URL",
    );
  });

  it("reports only the fields that fail validation", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/codelap");
    vi.stubEnv("DIRECT_URL", "postgresql://localhost:5432/codelap");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    // AUTH_SECRET must be at least 16 characters.
    vi.stubEnv("AUTH_SECRET", "too-short");

    expect(() => getEnv()).toThrowError("Invalid or missing environment variables: AUTH_SECRET");
  });

  it("returns the parsed values once all variables are valid", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost:5432/codelap");
    vi.stubEnv("DIRECT_URL", "postgresql://localhost:5432/codelap");
    vi.stubEnv("AUTH_SECRET", "0123456789abcdef");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");

    const parsed = getEnv();
    expect(parsed.DATABASE_URL).toBe("postgresql://localhost:5432/codelap");
    expect(parsed.AUTH_SECRET).toBe("0123456789abcdef");
    expect(parsed.NEXT_PUBLIC_APP_URL).toBe("http://localhost:3000");
  });

  it("caches the parsed result for the process lifetime", () => {
    const first = getEnv();
    vi.unstubAllEnvs();

    // Even with the environment emptied again, the cached parse is reused.
    const second = getEnv();
    expect(second).toBe(first);
    expect(second.DATABASE_URL).toBe("postgresql://localhost:5432/codelap");
  });
});
