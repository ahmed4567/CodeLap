"use client";

import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { adminCreateCategoryAction, adminUpdateCategoryAction } from "@/actions/admin-categories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface CategoryFormInitial {
  name: string;
  slug: string;
  description: string | null;
  isFeatured: boolean;
  orderIndex: number;
}

export interface CategoryFormProps {
  mode: "create" | "edit";
  /** Required in edit mode; ignored in create mode. */
  categoryId?: string;
  initial?: CategoryFormInitial;
}

/**
 * Create/edit category form (P6-03, spec §14.4). The client renders fields
 * and relays raw input; the server action re-validates name, kebab slug,
 * description length, and ordering, and re-authorizes ADMIN on every
 * submission.
 */
export function CategoryForm({ mode, categoryId, initial }: CategoryFormProps) {
  const t = useTranslations("Admin.categories");
  const locale = useLocale();
  const router = useRouter();

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const input = {
      name: String(formData.get("name") ?? ""),
      slug: String(formData.get("slug") ?? ""),
      description: String(formData.get("description") ?? ""),
      isFeatured: formData.get("isFeatured") === "on" ? "true" : "false",
      orderIndex: String(formData.get("orderIndex") ?? "0"),
    };

    if (mode === "create") {
      const result = await adminCreateCategoryAction(input);
      if (result.ok) {
        router.push(`/${locale}/admin/categories/${result.categoryId}`);
        router.refresh();
      }
      return result;
    }
    const result = await adminUpdateCategoryAction(categoryId, input);
    if (result.ok) {
      // Server data is the source of truth — refetch so the detail page
      // reflects the database, not client state.
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  return (
    <form action={formAction} className="grid gap-5" data-testid="admin-category-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-category-name">{t("formNameLabel")}</Label>
          <Input
            id="admin-category-name"
            name="name"
            defaultValue={initial?.name}
            required
            minLength={2}
            maxLength={80}
            data-testid="admin-category-name-input"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-category-slug">{t("formSlugLabel")}</Label>
          <Input
            id="admin-category-slug"
            name="slug"
            defaultValue={initial?.slug}
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            minLength={2}
            maxLength={80}
            placeholder="category-slug"
            data-testid="admin-category-slug-input"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-category-description">{t("formDescriptionLabel")}</Label>
        <Textarea
          id="admin-category-description"
          name="description"
          defaultValue={initial?.description ?? ""}
          rows={3}
          maxLength={300}
          data-testid="admin-category-description-input"
        />
        <p className="text-muted-foreground text-xs">{t("formDescriptionHint")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-category-order">{t("formOrderLabel")}</Label>
          <Input
            id="admin-category-order"
            name="orderIndex"
            type="number"
            min={0}
            max={999}
            step={1}
            defaultValue={initial?.orderIndex ?? 0}
            data-testid="admin-category-order-input"
          />
          <p className="text-muted-foreground text-xs">{t("formOrderHint")}</p>
        </div>
        <div className="flex items-center gap-3 pt-6">
          <input
            id="admin-category-featured"
            type="checkbox"
            name="isFeatured"
            defaultChecked={initial?.isFeatured ?? false}
            className="size-4"
            data-testid="admin-category-featured-input"
          />
          <Label htmlFor="admin-category-featured" className="font-normal">
            {t("formFeaturedLabel")}
          </Label>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={isPending}
          data-testid={mode === "create" ? "admin-category-create-submit" : "admin-category-save"}
        >
          {isPending
            ? t(mode === "create" ? "creating" : "saving")
            : t(mode === "create" ? "createSubmit" : "save")}
        </Button>
        {state ? (
          state.ok ? (
            <span
              className="text-sm font-medium text-green-600"
              data-testid="admin-category-save-ok"
            >
              {t("savedOk")}
            </span>
          ) : (
            <span
              className="text-destructive text-sm font-medium"
              data-testid="admin-category-form-error"
            >
              {t(`errors.${state.error}`)}
            </span>
          )
        ) : null}
      </div>
    </form>
  );
}
