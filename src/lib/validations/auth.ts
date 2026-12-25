import { z } from "zod";

import { routing } from "@/i18n/routing";

export const loginSchema = z.object({
  email: z.email("invalid_email"),
  password: z.string().min(1, "required"),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "invalid_name").max(80, "invalid_name"),
    email: z.email("invalid_email"),
    password: z
      .string()
      .min(8, "password_too_short")
      .max(72, "password_too_long"),
    confirmPassword: z.string().min(1, "required"),
    terms: z.boolean().refine((value) => value === true, "terms_required"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "password_mismatch",
  });

export const forgotPasswordSchema = z.object({
  email: z.email("invalid_email"),
  locale: z.enum(routing.locales),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, "required"),
    password: z
      .string()
      .min(8, "password_too_short")
      .max(72, "password_too_long"),
    confirmPassword: z.string().min(1, "required"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "password_mismatch",
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
