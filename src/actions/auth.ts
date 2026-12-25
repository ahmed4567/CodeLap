"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";

import { db } from "@/lib/db";
import { signOut } from "@/lib/auth";
import { sendPasswordResetEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateToken, hashToken, PASSWORD_RESET_TOKEN_TTL_MS } from "@/lib/tokens";
import {
  forgotPasswordSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth";

const BCRYPT_ROUNDS = 12;

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2002";
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

export type RegisterResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "exists" | "rate_limited" };

export async function registerAction(input: unknown): Promise<RegisterResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const limit = await checkRateLimit(
    "register",
    `ip:${await clientIdentifier()}`,
  );
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { name, email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) return { ok: false, error: "exists" };

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    await db.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        profile: { create: {} },
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "exists" };
    throw error;
  }

  logger.info("User registered", { email: normalizedEmail });
  return { ok: true };
}

export type ForgotPasswordResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "rate_limited" };

export async function forgotPasswordAction(
  input: unknown,
): Promise<ForgotPasswordResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const limit = await checkRateLimit(
    "passwordReset",
    `ip:${await clientIdentifier()}`,
  );
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { email, locale } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const user = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  // Always report success to prevent account enumeration.
  if (!user) {
    logger.info("Password reset requested for unknown email");
    return { ok: true };
  }

  const token = generateToken();

  await db.verificationToken.deleteMany({
    where: { identifier: normalizedEmail },
  });

  await db.verificationToken.create({
    data: {
      identifier: normalizedEmail,
      token: hashToken(token),
      expires: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
    },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const resetUrl = `${appUrl}/${locale}/reset-password?token=${token}`;

  const delivered = await sendPasswordResetEmail({
    to: normalizedEmail,
    resetUrl,
    locale,
  });

  logger.info("Password reset requested", { delivered });
  return { ok: true };
}

export type ResetPasswordResult =
  | { ok: true }
  | { ok: false; error: "invalid" | "expired" | "rate_limited" };

export async function resetPasswordAction(
  input: unknown,
): Promise<ResetPasswordResult> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };

  const limit = await checkRateLimit(
    "passwordReset",
    `ip:${await clientIdentifier()}`,
  );
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const { token, password } = parsed.data;

  const record = await db.verificationToken.findUnique({
    where: { token: hashToken(token) },
  });
  if (!record || record.expires < new Date()) {
    if (record) {
      await db.verificationToken.delete({ where: { token: record.token } });
    }
    return { ok: false, error: "expired" };
  }

  const user = await db.user.findUnique({
    where: { email: record.identifier },
    select: { id: true },
  });
  if (!user) {
    await db.verificationToken.delete({ where: { token: record.token } });
    return { ok: false, error: "expired" };
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // Token is consumed in the same transaction as the update: one-time use.
  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { passwordHash },
    }),
    db.verificationToken.delete({ where: { token: record.token } }),
  ]);

  logger.info("Password reset completed", { userId: user.id });
  return { ok: true };
}
