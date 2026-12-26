import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BadgeCheck, ShieldX } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCertificateByVerificationId } from "@/lib/certificates";

interface VerifyPageProps {
  params: Promise<{ locale: string; code: string }>;
}

export async function generateMetadata({
  params,
}: Pick<VerifyPageProps, "params">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Verify" });
  return { title: `${t("title")} — CodeLap` };
}

/**
 * Public certificate verification (P4-04): resolves any certificate by its
 * verification code with no sign-in required, and reports validity or
 * revocation. Revoked certificates keep their record; the PDF download is
 * blocked for revoked ones at the route handler.
 */
export default async function VerifyPage({ params }: VerifyPageProps) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Verify" });

  const certificate = await getCertificateByVerificationId(code.toUpperCase());
  if (!certificate) notFound();

  const issued = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(certificate.issuedAt);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-bold">{t("title")}</h1>

      <Card className="mt-6" data-testid="certificate-verification">
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{certificate.studentName}</h2>
            {certificate.revokedAt ? (
              <Badge variant="destructive" data-testid="certificate-revoked">
                <ShieldX aria-hidden className="h-3 w-3" />
                {t("revokedBadge")}
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-emerald-600 text-emerald-700"
                data-testid="certificate-valid"
              >
                <BadgeCheck aria-hidden className="h-3 w-3" />
                {t("validBadge")}
              </Badge>
            )}
          </div>

          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground text-xs uppercase">{t("courseLabel")}</dt>
              <dd className="mt-1 font-medium">{certificate.courseTitle}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase">{t("instructorLabel")}</dt>
              <dd className="mt-1 font-medium">{certificate.instructorName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase">{t("issuedLabel")}</dt>
              <dd className="mt-1 font-medium">{issued}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs uppercase">{t("idLabel")}</dt>
              <dd className="mt-1 font-mono text-xs">{certificate.verificationId}</dd>
            </div>
          </dl>

          {!certificate.revokedAt ? (
            <Button variant="outline" asChild>
              <a href={`/api/certificates/${certificate.verificationId}/pdf`}>
                {t("downloadPdf")}
              </a>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
