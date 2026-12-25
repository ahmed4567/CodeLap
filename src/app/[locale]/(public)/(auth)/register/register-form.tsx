"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { registerAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link, useRouter } from "@/i18n/navigation";
import { registerSchema, type RegisterValues } from "@/lib/validations/auth";

export function RegisterForm() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const [serverError, setServerError] = useState<
    "exists" | "rate_limited" | null
  >(null);

  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      terms: false,
    },
  });

  async function onSubmit(values: RegisterValues) {
    setServerError(null);

    const result = await registerAction(values);

    if (!result.ok) {
      setServerError(result.error === "invalid" ? null : result.error);
      if (result.error === "invalid") {
        form.setError("email", { message: "invalid" });
      }
      return;
    }

    // Account created: sign the user in directly.
    const signInResult = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (signInResult?.error) {
      router.replace("/login");
      router.refresh();
      return;
    }

    router.replace("/");
    router.refresh();
  }

  const { errors, isSubmitting } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("registerTitle")}</CardTitle>
        <CardDescription>{t("registerDescription")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          {serverError === "exists" && (
            <p className="text-destructive text-sm" role="alert">
              {t("emailTaken")}
            </p>
          )}
          {serverError === "rate_limited" && (
            <p className="text-destructive text-sm" role="alert">
              {t("rateLimited")}
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="name">{t("name")}</Label>
            <Input
              id="name"
              autoComplete="name"
              aria-invalid={Boolean(errors.name)}
              {...form.register("name")}
            />
            {errors.name && (
              <p className="text-destructive text-sm">
                {t(errors.name.message ?? "invalid")}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("email")}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              {...form.register("email")}
            />
            {errors.email && (
              <p className="text-destructive text-sm">
                {t(errors.email.message ?? "invalid")}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.password)}
                {...form.register("password")}
              />
              {errors.password && (
                <p className="text-destructive text-sm">
                  {t(errors.password.message ?? "invalid")}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{t("confirmPassword")}</Label>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...form.register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p className="text-destructive text-sm">
                  {t(errors.confirmPassword.message ?? "invalid")}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-start gap-2">
              <input
                id="terms"
                type="checkbox"
                className="accent-primary mt-1 size-4 shrink-0"
                aria-invalid={Boolean(errors.terms)}
                {...form.register("terms")}
              />
              <span className="text-muted-foreground text-sm leading-relaxed">
                {t("termsLabel")}
              </span>
            </label>
            {errors.terms && (
              <p className="text-destructive text-sm">
                {t(errors.terms.message ?? "invalid")}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t("submitting") : t("registerSubmit")}
          </Button>
        </form>

        <p className="text-muted-foreground mt-4 text-center text-sm">
          {t("haveAccount")}{" "}
          <Link
            href="/login"
            className="text-primary underline-offset-4 hover:underline"
          >
            {t("loginLink")}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
