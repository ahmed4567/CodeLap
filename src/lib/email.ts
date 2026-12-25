import nodemailer from "nodemailer";

import { logger } from "@/lib/logger";

interface SendPasswordResetEmailInput {
  to: string;
  resetUrl: string;
  locale: "en" | "ar";
}

const SUBJECTS: Record<"en" | "ar", string> = {
  en: "Reset your CodeLap password",
  ar: "إعادة تعيين كلمة مرور كود لاب",
};

export function buildResetEmail(
  resetUrl: string,
  locale: "en" | "ar",
): { subject: string; text: string; html: string } {
  const en = locale === "en";

  const text = en
    ? `Hello,\n\nReset your CodeLap password using the link below (valid for 1 hour, one-time use):\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.\n`
    : `مرحبًا،\n\nأعد تعيين كلمة مرور كود لاب عبر الرابط التالي (صالح لمدة ساعة، وللاستخدام مرة واحدة):\n\n${resetUrl}\n\nإذا لم تطلب هذا، يمكنك تجاهل هذه الرسالة بأمان.\n`;

  const html = en
    ? `<p>Hello,</p><p>Reset your CodeLap password using the button below (valid for 1 hour, one-time use):</p><p><a href="${resetUrl}">Reset password</a></p><p style="color:#6b7280">${resetUrl}</p><p>If you did not request this, you can safely ignore this email.</p>`
    : `<p>مرحبًا،</p><p>أعد تعيين كلمة مرور كود لاب عبر الزر التالي (صالح لمدة ساعة، وللاستخدام مرة واحدة):</p><p><a href="${resetUrl}">إعادة تعيين كلمة المرور</a></p><p style="color:#6b7280">${resetUrl}</p><p>إذا لم تطلب هذا، يمكنك تجاهل هذه الرسالة بأمان.</p>`;

  return { subject: SUBJECTS[locale], text, html };
}

/**
 * Sends the password-reset email. Returns false (and logs the reset link)
 * when SMTP is not configured — development mode.
 */
export async function sendPasswordResetEmail({
  to,
  resetUrl,
  locale,
}: SendPasswordResetEmailInput): Promise<boolean> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    logger.info("SMTP not configured; reset link logged for development", {
      to,
      resetUrl,
    });
    return false;
  }

  const port = Number(process.env.SMTP_PORT ?? "587");
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASSWORD
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          }
        : undefined,
  });

  const { subject, text, html } = buildResetEmail(resetUrl, locale);

  try {
    await transport.sendMail({
      from: process.env.EMAIL_FROM ?? `CodeLap <no-reply@${host}>`,
      to,
      subject,
      text,
      html,
    });
    return true;
  } catch (error) {
    logger.error("Failed to send password reset email", { error: String(error) });
    throw error;
  }
}
