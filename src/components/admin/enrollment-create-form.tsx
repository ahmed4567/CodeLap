"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { adminCreateEnrollmentAction } from "@/actions/admin-enrollments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAYMENT_METHODS } from "@/lib/validations/admin-enrollments";

export interface EnrollmentCreateFormUser {
  id: string;
  name: string;
  email: string;
}

export interface EnrollmentCreateFormCourse {
  id: string;
  title: string;
  pricingModel: string;
  price: number | null;
  currency: string | null;
  status: string;
}

export interface EnrollmentCreateFormProps {
  users: EnrollmentCreateFormUser[];
  courses: EnrollmentCreateFormCourse[];
  /** Pre-selected user (e.g. "grant course" from the user detail page). */
  defaultUserId?: string;
}

function todayInputValue(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Grant-course form (P6-06, decision D-01): an admin picks a user + a course
 * and records the offline payment that was collected for it — this is how a
 * purchase lands in the platform since payments happen offline. The client
 * holds no authorization or pricing logic: it pre-fills the amount from the
 * course price as a convenience, and the server action re-validates every
 * field and re-authorizes ADMIN before writing.
 */
export function EnrollmentCreateForm({ users, courses, defaultUserId }: EnrollmentCreateFormProps) {
  const t = useTranslations("Admin.enrollments");
  const locale = useLocale();
  const router = useRouter();

  const [courseId, setCourseId] = useState("");
  const [recordPayment, setRecordPayment] = useState(false);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("BANK_TRANSFER");
  const [paidAt, setPaidAt] = useState(todayInputValue());

  const selectedCourse = courses.find((course) => course.id === courseId) ?? null;

  function onCourseChange(nextCourseId: string) {
    setCourseId(nextCourseId);
    const course = courses.find((item) => item.id === nextCourseId) ?? null;
    if (course) {
      // Convenience pre-fill: the collected amount usually equals the course
      // price; the admin can adjust it for agreed discounts.
      setRecordPayment(course.pricingModel !== "FREE");
      setAmount(course.price !== null ? course.price.toFixed(2) : "");
    } else {
      setRecordPayment(false);
      setAmount("");
    }
  }

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const payment = recordPayment
      ? {
          amount: String(formData.get("amount") ?? ""),
          method: String(formData.get("method") ?? ""),
          reference: String(formData.get("reference") ?? ""),
          note: String(formData.get("note") ?? ""),
          paidAt: String(formData.get("paidAt") ?? ""),
        }
      : undefined;

    const result = await adminCreateEnrollmentAction(
      formData.get("userId"),
      formData.get("courseId"),
      payment,
    );
    if (result.ok) {
      router.push(`/${locale}/admin/enrollments/${result.enrollmentId}`);
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form action={formAction} className="grid gap-5" data-testid="admin-enrollment-create-form">
      <div className="grid gap-2">
        <Label htmlFor="admin-enrollment-user">{t("createUserLabel")}</Label>
        <select
          id="admin-enrollment-user"
          name="userId"
          defaultValue={defaultUserId ?? ""}
          required
          className={selectClass}
          data-testid="admin-enrollment-user-select"
        >
          <option value="">{t("createUserPlaceholder")}</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name} — {user.email}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-enrollment-course">{t("createCourseLabel")}</Label>
        <select
          id="admin-enrollment-course"
          name="courseId"
          value={courseId}
          onChange={(event) => onCourseChange(event.target.value)}
          required
          className={selectClass}
          data-testid="admin-enrollment-course-select"
        >
          <option value="">{t("createCoursePlaceholder")}</option>
          {courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
              {course.pricingModel !== "FREE" && course.price !== null
                ? ` — ${course.currency ?? "USD"} ${course.price.toFixed(2)}`
                : course.pricingModel === "FREE"
                  ? ` — ${t("pricing.FREE")}`
                  : ""}
            </option>
          ))}
        </select>
        {selectedCourse && selectedCourse.status !== "PUBLISHED" ? (
          <p
            className="text-muted-foreground text-xs"
            data-testid="admin-enrollment-course-status-hint"
          >
            {t("courseStatusHint", { status: t(`courseStatuses.${selectedCourse.status}`) })}
          </p>
        ) : null}
      </div>

      <div className="rounded-lg border p-4">
        <div className="flex items-center gap-3">
          <input
            id="admin-enrollment-record-payment"
            type="checkbox"
            checked={recordPayment}
            onChange={(event) => {
              setRecordPayment(event.target.checked);
              if (event.target.checked && amount === "" && selectedCourse?.price != null) {
                setAmount(selectedCourse.price.toFixed(2));
              }
            }}
            className="size-4"
            data-testid="admin-enrollment-record-payment"
          />
          <Label htmlFor="admin-enrollment-record-payment" className="font-medium">
            {t("recordPaymentLabel")}
          </Label>
          {selectedCourse ? (
            <span className="text-muted-foreground text-xs">
              {t("coursePriceHint", {
                price:
                  selectedCourse.price !== null
                    ? `${selectedCourse.currency ?? "USD"} ${selectedCourse.price.toFixed(2)}`
                    : t("pricing.FREE"),
              })}
            </span>
          ) : null}
        </div>

        {recordPayment ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="admin-payment-amount">{t("amountLabel")}</Label>
              <Input
                id="admin-payment-amount"
                name="amount"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
                inputMode="decimal"
                autoComplete="off"
                data-testid="admin-payment-amount-input"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-payment-method">{t("methodLabel")}</Label>
              <select
                id="admin-payment-method"
                name="method"
                value={method}
                onChange={(event) => setMethod(event.target.value)}
                className={selectClass}
                data-testid="admin-payment-method-select"
              >
                {PAYMENT_METHODS.map((item) => (
                  <option key={item} value={item}>
                    {t(`methods.${item}`)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-payment-reference">{t("referenceLabel")}</Label>
              <Input
                id="admin-payment-reference"
                name="reference"
                maxLength={64}
                autoComplete="off"
                placeholder={t("referencePlaceholder")}
                data-testid="admin-payment-reference-input"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="admin-payment-date">{t("paidAtLabel")}</Label>
              <Input
                id="admin-payment-date"
                name="paidAt"
                type="date"
                value={paidAt}
                onChange={(event) => setPaidAt(event.target.value)}
                required
                data-testid="admin-payment-date-input"
              />
            </div>

            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="admin-payment-note">{t("noteLabel")}</Label>
              <Input
                id="admin-payment-note"
                name="note"
                maxLength={500}
                autoComplete="off"
                placeholder={t("notePlaceholder")}
                data-testid="admin-payment-note-input"
              />
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground mt-2 text-xs">{t("noPaymentHint")}</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending} data-testid="admin-enrollment-create-submit">
          {isPending ? t("creating") : t("createSubmit")}
        </Button>
        {state && !state.ok ? (
          <span
            className="text-destructive text-sm font-medium"
            data-testid="admin-enrollment-create-error"
          >
            {t(`errors.${state.error}`)}
          </span>
        ) : null}
      </div>
    </form>
  );
}
