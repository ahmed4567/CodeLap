import { describe, expect, it } from "vitest";

import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";

const validRegister = {
  name: "Sara Hassan",
  email: "sara@example.com",
  password: "password123",
  confirmPassword: "password123",
  terms: true,
};

describe("registerSchema", () => {
  it("accepts valid input", () => {
    expect(registerSchema.safeParse(validRegister).success).toBe(true);
  });

  it("rejects mismatched passwords", () => {
    const values = { ...validRegister, confirmPassword: "different123" };
    const result = registerSchema.safeParse(values);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "confirmPassword")).toBe(true);
    }
  });

  it("rejects unaccepted terms", () => {
    const values = { ...validRegister, terms: false };
    expect(registerSchema.safeParse(values).success).toBe(false);
  });

  it("rejects short passwords", () => {
    const values = {
      ...validRegister,
      password: "short",
      confirmPassword: "short",
    };
    expect(registerSchema.safeParse(values).success).toBe(false);
  });

  it("rejects too-long passwords", () => {
    const values = {
      ...validRegister,
      password: "a".repeat(80),
      confirmPassword: "a".repeat(80),
    };
    expect(registerSchema.safeParse(values).success).toBe(false);
  });

  it("rejects invalid emails", () => {
    expect(
      registerSchema.safeParse({ ...validRegister, email: "not-an-email" }).success,
    ).toBe(false);
  });

  it("rejects names that are too short", () => {
    expect(registerSchema.safeParse({ ...validRegister, name: "S" }).success).toBe(false);
  });
});

describe("loginSchema", () => {
  it("accepts an email and password", () => {
    expect(
      loginSchema.safeParse({ email: "user@example.com", password: "secret" }).success,
    ).toBe(true);
  });

  it("rejects invalid emails", () => {
    expect(
      loginSchema.safeParse({ email: "nope", password: "secret" }).success,
    ).toBe(false);
  });

  it("rejects empty passwords", () => {
    expect(
      loginSchema.safeParse({ email: "user@example.com", password: "" }).success,
    ).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("accepts email and locale", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: "user@example.com", locale: "en" }).success,
    ).toBe(true);
  });

  it("requires a locale", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: "user@example.com" }).success,
    ).toBe(false);
  });

  it("rejects unsupported locales", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: "user@example.com", locale: "fr" }).success,
    ).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts token plus matching passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        token: "abc123",
        password: "password123",
        confirmPassword: "password123",
      }).success,
    ).toBe(true);
  });

  it("requires a token", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "password123",
        confirmPassword: "password123",
      }).success,
    ).toBe(false);
  });

  it("rejects mismatched passwords", () => {
    expect(
      resetPasswordSchema.safeParse({
        token: "abc123",
        password: "password123",
        confirmPassword: "different123",
      }).success,
    ).toBe(false);
  });
});
