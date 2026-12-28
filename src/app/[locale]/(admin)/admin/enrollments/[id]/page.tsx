import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";

import { EnrollmentDeleteAction } from "@/components/admin/enrollment-delete-action";
import { EnrollmentStatusForm } from "@/components/admin/enrollment-status-form";
import { PaymentForm } from "@/components/admin/payment-form";
import { PaymentRefundAction } from "@/components/admin/payment-refund-action";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminEnrollmentDetail } from "@/lib/admin-enrollments";
import { paymentListState } from "@/lib/admin-enrollment-policy";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Enrollment — Admin — CodeLap",
};

interface AdminEnrollmentDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

/**
 * Admin enrollment detail (P6-06, spec §14.2): the course a user bought —
 * learner + course context, learning progress, the enrollment status
 * override, and the offline-payment ledger (record/edit/refund). Every
 * mutation is re-authorized in the server action; the (admin) layout plus
 * this page's guard keep the area ADMIN-only.
 */
export default async function AdminEnrollmentDetailPage({
  params,
}: AdminEnrollmentDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.enrollments" });

  const enrollment = await getAdminEnrollmentDetail(id);
  if (!enrollment) notFound();

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  const payment = enrollment.payment;
  const paymentState = paymentListState(payment);
  const canRefund = payment !== null && payment.status === "PAID";
  const money = (amount: number) =>
    `${payment?.currency ?? enrollment.course.currency ?? "USD"} ${amount.toFixed(2)}`;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <Link
        href="/admin/enrollments"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-enrollment-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToEnrollments")}
      </Link>

      {/* Context header: the learner + the course they bought */}
      <div className="flex flex-wrap items-start gap-4" data-testid="admin-enrollment-header">
        <div className="min-w-0">
          <h1
            className="text-2xl font-bold sm:text-3xl"
            data-testid="admin-enrollment-course-title"
          >
            {enrollment.course.title}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            <Link
              href={`/admin/users/${enrollment.user.id}`}
              className="font-medium hover:underline"
            >
              {enrollment.user.name}
            </Link>
            <span className="text-muted-foreground"> — {enrollment.user.email}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline" data-testid="admin-enrollment-detail-status">
              {t(`statuses.${enrollment.status}`)}
            </Badge>
            <Badge variant="secondary">{t(`pricing.${enrollment.course.pricingModel}`)}</Badge>
            {enrollment.course.status !== "PUBLISHED" ? (
              <Badge variant="outline">{t(`courseStatuses.${enrollment.course.status}`)}</Badge>
            ) : null}
            {paymentState !== "NONE" ? (
              <Badge variant={paymentState === "REFUNDED" ? "destructive" : "default"}>
                {t(`payments.${paymentState}`)}
              </Badge>
            ) : null}
          </div>
        </div>
        <dl className="ms-auto grid gap-1 text-sm">
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{t("colEnrolled")}</dt>
            <dd className="font-medium" data-testid="admin-enrollment-enrolled-at">
              {dateFormat.format(enrollment.enrolledAt)}
            </dd>
          </div>
          {enrollment.completedAt ? (
            <div className="flex items-center gap-2">
              <dt className="text-muted-foreground">{t("completedAt")}</dt>
              <dd className="font-medium" data-testid="admin-enrollment-completed-at">
                {dateFormat.format(enrollment.completedAt)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{t("progressLabel")}</dt>
            <dd className="font-medium" data-testid="admin-enrollment-progress">
              {t("progressValue", {
                completed: enrollment.lessonsCompleted,
                total: enrollment.lessonsTotal,
              })}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{t("instructorLabel")}</dt>
            <dd className="font-medium">{enrollment.course.instructorName}</dd>
          </div>
          {enrollment.certificateId ? (
            <div className="flex items-center gap-2">
              <dt className="text-muted-foreground">{t("certificateLabel")}</dt>
              <dd className="font-medium" data-testid="admin-enrollment-certificate">
                {t("certificateIssued")}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {/* Management panels */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="admin-enrollment-status-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-enrollment-status-heading">
                {t("statusHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EnrollmentStatusForm
                enrollmentId={enrollment.id}
                currentStatus={enrollment.status}
              />
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="admin-payment-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-payment-heading">
                {payment ? t("paymentHeading") : t("recordPaymentHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6">
              {payment ? (
                <p className="text-muted-foreground text-sm" data-testid="admin-payment-summary">
                  {t("paymentSummary", {
                    amount: money(payment.amount),
                    method: t(`methods.${payment.method}`),
                    date: dateFormat.format(payment.paidAt),
                  })}
                  {payment.recordedByName ? (
                    <span className="block text-xs">
                      {t("recordedBy", { name: payment.recordedByName })}
                    </span>
                  ) : null}
                  {payment.refundedAt ? (
                    <span className="block text-xs">
                      {t("refundedOn", { date: dateFormat.format(payment.refundedAt) })}
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {enrollment.course.price !== null
                    ? t("recordPaymentCourseHint", { price: money(enrollment.course.price) })
                    : t("noPaymentNote")}
                </p>
              )}

              <PaymentForm
                enrollmentId={enrollment.id}
                existing={
                  payment
                    ? {
                        amount: payment.amount,
                        method: payment.method,
                        reference: payment.reference,
                        note: payment.note,
                        paidAt: payment.paidAt,
                      }
                    : null
                }
                suggestedAmount={enrollment.course.price}
              />

              <PaymentRefundAction
                enrollmentId={enrollment.id}
                canRefund={canRefund}
                alreadyRefunded={paymentState === "REFUNDED"}
              />
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="admin-enrollment-danger-heading" className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-enrollment-danger-heading">
                {t("dangerHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EnrollmentDeleteAction
                enrollmentId={enrollment.id}
                userName={enrollment.user.name}
                courseTitle={enrollment.course.title}
              />
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
