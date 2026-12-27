import { ROLES, type Role } from "@/lib/rbac";

export type UserStatus = "ACTIVE" | "SUSPENDED";

export interface AdminTargetUser {
  id: string;
  role: Role;
  status: UserStatus;
}

export interface AdminUserChange {
  role?: Role;
  status?: UserStatus;
}

/**
 * Self-targeting rule (P6-02): an admin may not edit, re-role, suspend, or
 * restore *themselves* through the user management panel — the classic
 * self-lockout paths are "demote yourself to STUDENT" and "suspend yourself".
 * Profile self-service (name changes) arrives with the account-settings area.
 */
export function isSelfTarget(actingUserId: string, targetUserId: string): boolean {
  return actingUserId === targetUserId;
}

/**
 * Last-admin invariant (P6-02): after applying `change` to `target`, the
 * platform must still have at least one ACTIVE ADMIN. `otherActiveAdmins` is
 * the count of ACTIVE ADMINs *excluding* the target user. When the target is
 * the only admin, demotion and suspension are both rejected — this is the
 * "no privilege escalation" (and no self-contains-lockout) guarantee: the
 * guard itself can never remove the last admin from the system.
 */
export function lastAdminViolation(
  target: { role: Role; status: UserStatus },
  change: AdminUserChange,
  otherActiveAdmins: number,
): boolean {
  const finalRole = change.role ?? target.role;
  const finalStatus = change.status ?? target.status;
  const targetRemainsActiveAdmin = finalRole === "ADMIN" && finalStatus === "ACTIVE";
  return !targetRemainsActiveAdmin && otherActiveAdmins === 0;
}

/**
 * Whether a role string is one a user can be assigned through admin user
 * management (the full Role enum — spec §14.2 lets admins assign roles).
 */
export function isAssignableRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
