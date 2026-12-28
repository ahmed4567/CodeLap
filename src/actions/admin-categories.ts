"use server";

import { headers } from "next/headers";
import { updateTag } from "next/cache";

import { db } from "@/lib/db";
import { countCategoryCourses, findAdminCategoryTarget } from "@/lib/admin-categories";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { isRole, roleAtLeast } from "@/lib/rbac";
import {
  adminCategoryCreateSchema,
  adminCategoryUpdateSchema,
} from "@/lib/validations/admin-categories";

export type AdminCategoryActionError =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "invalid_input"
  | "duplicate"
  | "category_in_use"
  | "rate_limited";

export type AdminCategoryMutationResult =
  | { ok: true }
  | { ok: false; error: AdminCategoryActionError };
export type AdminCategoryCreateResult =
  | { ok: true; categoryId: string }
  | { ok: false; error: AdminCategoryActionError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

/**
 * Shared auth gate for every admin category mutation (P6-03). ADMIN-only,
 * enforced on the server regardless of what the UI allowed: guests and
 * suspended users are rejected, and every role below ADMIN is forbidden.
 */
async function requireAdmin(): Promise<
  | { ok: false; error: AdminCategoryActionError }
  | { ok: true; actingUserId: string }
> {
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminCatalog",
    `user:${acting.id}:${await clientIdentifier()}`,
  );
  if (!limit.success) {
    return { ok: false, error: "rate_limited" };
  }

  return { ok: true, actingUserId: acting.id };
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2002";
}

/**
 * Creates a category (P6-03, spec §14.4). Server-side guards: ADMIN only;
 * name and slug validated here, never trusted from the client; the slug is
 * unique — the constraint is the source of truth and races report
 * `duplicate`.
 */
export async function adminCreateCategoryAction(
  input: unknown,
): Promise<AdminCategoryCreateResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  const parsed = adminCategoryCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const category = parsed.data;

  try {
    const created = await db.category.create({
      data: {
        name: category.name,
        slug: category.slug,
        description: category.description,
        isFeatured: category.isFeatured,
        orderIndex: category.orderIndex,
      },
      select: { id: true },
    });

    // Category names ride inside the cached public catalog cards, so the
    // "courses" tag is updated alongside the uncached filter options.
    updateTag("courses");
    logger.info("Admin created category", {
      actingUserId: gate.actingUserId,
      categoryId: created.id,
      slug: category.slug,
    });
    return { ok: true, categoryId: created.id };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "duplicate" };
    }
    throw error;
  }
}

/**
 * Updates a category (P6-03, spec §14.4): name, slug, description,
 * featured flag, and ordering. Slug edits are allowed (the catalog filters
 * re-resolve by slug on every request) but must stay unique.
 */
export async function adminUpdateCategoryAction(
  categoryId: unknown,
  input: unknown,
): Promise<AdminCategoryMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof categoryId !== "string" || categoryId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const parsed = adminCategoryUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const category = parsed.data;

  const target = await findAdminCategoryTarget(categoryId);
  if (!target) return { ok: false, error: "not_found" };

  try {
    await db.category.update({
      where: { id: target.id },
      data: {
        name: category.name,
        slug: category.slug,
        description: category.description,
        isFeatured: category.isFeatured,
        orderIndex: category.orderIndex,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, error: "duplicate" };
    }
    throw error;
  }

  updateTag("courses");
  logger.info("Admin updated category", {
    actingUserId: gate.actingUserId,
    categoryId: target.id,
    slug: category.slug,
  });
  return { ok: true };
}

/**
 * Deletes a category (P6-03, spec §14.4). Integrity rule: a category with
 * courses still assigned cannot be deleted — courses carry a categoryId FK,
 * so the operator reassigns or archives them first; the check runs
 * server-side on the live count, never trusting the client.
 */
export async function adminDeleteCategoryAction(
  categoryId: unknown,
): Promise<AdminCategoryMutationResult> {
  const gate = await requireAdmin();
  if (!gate.ok) return gate;

  if (typeof categoryId !== "string" || categoryId.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const target = await findAdminCategoryTarget(categoryId);
  if (!target) return { ok: false, error: "not_found" };

  const assigned = await countCategoryCourses(target.id);
  if (assigned > 0) {
    logger.warn("Rejected category deletion with assigned courses", {
      actingUserId: gate.actingUserId,
      categoryId: target.id,
      assigned,
    });
    return { ok: false, error: "category_in_use" };
  }

  await db.category.delete({ where: { id: target.id } });

  updateTag("courses");
  logger.info("Admin deleted category", {
    actingUserId: gate.actingUserId,
    categoryId: target.id,
    slug: target.slug,
  });
  return { ok: true };
}
