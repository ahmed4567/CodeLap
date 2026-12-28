/**
 * Pure policy rules for admin enrollment + offline payment management
 * (P6-06). Kept free of I/O so the invariants are unit-testable: the actions
 * in `src/actions/admin-enrollments.ts` apply them around database writes.
 */

/** Narrow payment snapshot the policy reasons about. */
export interface PaymentPolicySnapshot {
  status: "PAID" | "REFUNDED";
}

/**
 * Whether a payment may be refunded: a refund needs an existing PAID
 * payment — nothing to refund when none was recorded, and a REFUNDED
 * payment cannot be refunded twice.
 */
export function refundViolation(
  payment: PaymentPolicySnapshot | null | undefined,
): "no_payment" | "already_refunded" | null {
  if (!payment) return "no_payment";
  if (payment.status === "REFUNDED") return "already_refunded";
  return null;
}

/**
 * How the enrollments list badges a payment: free means no payment was
 * recorded for the enrollment (admin-granted or free course).
 */
export function paymentListState(
  payment: PaymentPolicySnapshot | null | undefined,
): "NONE" | "PAID" | "REFUNDED" {
  if (!payment) return "NONE";
  return payment.status;
}
