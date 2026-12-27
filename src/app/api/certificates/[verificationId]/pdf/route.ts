import { NextResponse } from "next/server";

import { getCertificateByVerificationId } from "@/lib/certificates";
import { buildCertificatePdf } from "@/lib/pdf";
import { getEnv } from "@/lib/env";

interface PdfRouteContext {
  params: Promise<{ verificationId: string }>;
}

function verificationUrl(verificationId: string): string {
  // Resolved per request (lazy validation) so the module stays importable
  // at build time without runtime env vars.
  const base = getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  return `${base}/verify/${verificationId}`;
}

/**
 * Public certificate PDF download (P4-04). Anyone holding the verification
 * code — shared links included — can fetch the PDF; the data on it is
 * public through the verification page anyway. Revoked certificates are
 * no longer downloadable.
 */
export async function GET(_request: Request, context: PdfRouteContext) {
  const { verificationId } = await context.params;
  const certificate = await getCertificateByVerificationId(verificationId.toUpperCase());
  if (!certificate || certificate.revokedAt) {
    return NextResponse.json({ error: "certificate_not_found" }, { status: 404 });
  }

  const pdf = await buildCertificatePdf({
    studentName: certificate.studentName,
    courseTitle: certificate.courseTitle,
    instructorName: certificate.instructorName,
    issuedAt: certificate.issuedAt,
    verificationId: certificate.verificationId,
    verificationUrl: verificationUrl(certificate.verificationId),
  });

  return new NextResponse(pdf as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="codelap-certificate-${certificate.verificationId}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
