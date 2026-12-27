"use server";

import { headers } from "next/headers";

import { db } from "@/lib/db";
import { isSelfTarget, lastAdminViolation, type AdminTargetUser } from "@/lib/admin-user-policy";
import { countOtherActiveAdmins, findAdminUserTarget } from "@/lib/admin-users";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { roleAtLeast, isRole } from "@/lib/rbac";
import {
  adminUserUpdateSchema,
  isValidAdminUserStatus,
  type AdminUserStatus,
} from "@/lib/validations/admin-users";

export type AdminUserActionError =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "invalid_input"
  | "self_target"
  | "last_admin"
  | "rate_limited";

export type AdminUserUpdateResult = { ok: true } | { ok: false; error: AdminUserActionError };
export type AdminUserStatusResult = { ok: true; status: AdminUserStatus } | { ok: false; error: AdminUserActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

/** Result of the shared pre-flight guard chain for admin user mutations. */
type Preflight =
  | { ok: false; error: AdminUserActionError }
  | { ok: true; actingUserId: string; target: AdminTargetUser };

async function preflight(userId: unknown): Promise<Preflight> {
  if (typeof userId !== "string" || userId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  // ADMIN (server-side only — never trusts the client): guests and suspended
  // users are rejected, and every role below ADMIN is forbidden from user
  // management regardless of what the UI allowed.
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminUsers",
    `user:${acting.id}:${await clientIdentifier()}`,
  );
  if (!limit.success) {
    return { ok: false, error: "rate_limited" };
  }

  if (isSelfTarget(acting.id, userId)) {
    return { ok: false, error: "self_target" };
  }

  const target = await findAdminUserTarget(userId);
  if (!target) {
    return { ok: false, error: "not_found" };
  }
  return { ok: true, actingUserId: acting.id, target };
}

/**
 * Updates a user's display name and role (P6-02, spec §14.2 "edit user
 * information / assign roles"). Server-side guards:
 *  - ADMIN only (every other caller is rejected with 401/403 semantics);
 *  - self-targeting is rejected (an admin cannot re-role themselves — the
 *    self-lockout path);
 *  - demoting the only remaining ACTIVE admin is rejected (last-admin
 *    invariant) — the system can never end up without an admin.
 */
export async function adminUpdateUserAction(
  userId: unknown,
  input: unknown,
): Promise<AdminUserUpdateResult> {
  const gate = await preflight(userId);
  if (!gate.ok) return gate;

  const parsed = adminUserUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { name, role } = parsed.data;

  // Only admins can be *demoted* — the last-admin invariant applies. Students
  // and instructors never carry admin rights, so their role changes are free.
  if (gate.target.role === "ADMIN" && role !== "ADMIN") {
    const otherActiveAdmins = await countOtherActiveAdmins(gate.target.id);
    if (lastAdminViolation(gate.target, { role }, otherActiveAdmins)) {
      logger.warn("Rejected last-admin demotion", { targetUserId: gate.target.id });
      return { ok: false, error: "last_admin" };
    }
  }

  await db.user.update({
    where: { id: gate.target.id },
    data: { name, role },
  });

  logger.info("Admin updated user", {
    actingUserId: gate.actingUserId,
    targetUserId: gate.target.id,
    role,
  });
  return { ok: true };
}

/**
 * Suspends or restores a user's account (P6-02, spec §14.2). Suspension
 * takes effect immediately for existing sessions: the auth layer re-reads
 * role/status from the database on every request (see src/lib/auth.ts), so a
 * suspended user's next request is rejected and their sign-in is blocked.
 * Guard chain: ADMIN only, no self-suspension, and the last ACTIVE admin
 * cannot be suspended.
 */
export async function adminSetUserStatusAction(
  userId: unknown,
  status: unknown,
): Promise<AdminUserStatusResult> {
  const gate = await preflight(userId);
  if (!gate.ok) return gate;

  if (!isValidAdminUserStatus(status)) {
    return { ok: false, error: "invalid_input" };
  }

  // Suspending the only remaining ACTIVE admin is rejected — the platform
  // must always keep at least one working admin account.
  if (status === "SUSPENDED" && gate.target.role === "ADMIN" && gate.target.status === "ACTIVE") {
    const otherActiveAdmins = await countOtherActiveAdmins(gate.target.id);
    if (lastAdminViolation(gate.target, { status }, otherActiveAdmins)) {
      logger.warn("Rejected last-admin suspension", { targetUserId: gate.target.id });
      return { ok: false, error: "last_admin" };
    }
  }

  if (gate.target.status === status) {
    return { ok: true, status };
  }

  await db.user.update({
    where: { id: gate.target.id },
    data: { status },
  });

  logger.info("Admin changed user status", {
    actingUserId: gate.actingUserId,
    targetUserId: gate.target.id,
    status,
  });
  return { ok: true, status };
}
