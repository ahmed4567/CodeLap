import "server-only";

import { getLocale } from "next-intl/server";

import { redirect } from "@/i18n/navigation";

import { auth } from "@/lib/auth";
import { forbidden, unauthorized } from "@/lib/errors";
import { isRole, roleAtLeast, type Role } from "@/lib/rbac";

export interface SessionUser {
  id: string;
  name?: string | null;
  email?: string | null;
  role: Role;
  status: "ACTIVE" | "SUSPENDED";
}

/** Current signed-in user, or null for guests. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return session.user as SessionUser;
}

/** Throws 401 for guests and suspended users. Use inside server actions. */
export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    throw unauthorized();
  }
  return user;
}

/** Throws 401/403 unless the user holds at least the given role. */
export async function requireRole(minimum: Role): Promise<SessionUser> {
  const user = await requireAuth();
  if (!isRole(user.role) || !roleAtLeast(user.role, minimum)) {
    throw forbidden();
  }
  return user;
}

/** Locale-aware redirect to the sign-in page; never returns. */
const redirectToLogin: (locale: string) => never = (locale) => redirect({ href: "/login", locale });

/**
 * Guard for protected layouts: redirects guests to the sign-in page
 * instead of throwing.
 */
export async function requireAuthOrRedirect(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    redirectToLogin(await getLocale());
  }
  return user;
}

/**
 * Guard for role-protected layouts (P6-01 admin area): guests go to the
 * sign-in page; signed-in users without the minimum role are sent back to
 * the site home rather than shown a forbidden page. Runs server-side on
 * every request through the layout.
 */
export async function requireRoleOrRedirect(minimum: Role): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    redirectToLogin(await getLocale());
  }
  if (!isRole(user.role) || !roleAtLeast(user.role, minimum)) {
    redirect({ href: "/", locale: await getLocale() });
  }
  return user;
}
