"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { adminDeleteCategoryAction } from "@/actions/admin-categories";
import { Button } from "@/components/ui/button";

export interface CategoryDeleteActionProps {
  categoryId: string;
  name: string;
  /** Categories with courses assigned can never be deleted — hint inline. */
  courseCount: number;
}

/**
 * Delete category control (P6-03, spec §14.4) with a two-step confirm. The
 * server refuses while any course still carries the category (reassign or
 * archive first); the count is a UI hint only — never trusted.
 */
export function CategoryDeleteAction({
  categoryId,
  name,
  courseCount,
}: CategoryDeleteActionProps) {
  const t = useTranslations("Admin.categories");
  const locale = useLocale();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    const result = await adminDeleteCategoryAction(categoryId);
    setPending(false);
    setConfirming(false);
    if (result.ok) {
      router.push(`/${locale}/admin/categories`);
      router.refresh();
    } else {
      setError(t(`errors.${result.error}`));
    }
  }

  return (
    <div className="grid gap-3" data-testid="admin-category-delete-action">
      <p className="text-muted-foreground text-sm">{t("deleteHelp")}</p>
      {courseCount > 0 ? (
        <p className="text-sm font-medium" data-testid="admin-category-delete-blocked">
          {t("deleteBlocked", { count: courseCount })}
        </p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{t("deleteConfirm", { category: name })}</span>
          <Button
            type="button"
            variant="destructive"
            onClick={remove}
            disabled={pending}
            data-testid="admin-category-delete-confirm"
          >
            {pending ? t("deleting") : t("deleteYes")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            {t("deleteNo")}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="destructive"
          onClick={() => setConfirming(true)}
          data-testid="admin-category-delete"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("deleteCategory")}
        </Button>
      )}
      {error ? (
        <span
          className="text-destructive text-sm font-medium"
          data-testid="admin-category-delete-error"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}
