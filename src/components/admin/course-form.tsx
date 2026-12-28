"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { adminCreateCourseAction, adminUpdateCourseAction } from "@/actions/admin-courses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { COURSE_LEVELS } from "@/lib/validations/catalog";
import {
  ADMIN_COURSE_LANGUAGES,
  ADMIN_COURSE_PRICING_MODELS,
} from "@/lib/validations/admin-courses";

export interface CourseFormCategory {
  id: string;
  name: string;
  slug: string;
}

export interface CourseFormInitial {
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  objectives: string[];
  prerequisites: string[];
  categoryId: string;
  instructorName: string;
  instructorBio: string | null;
  level: string;
  estimatedMinutes: number;
  language: string;
  pricingModel: string;
  price: number | null;
}

export interface CourseFormProps {
  mode: "create" | "edit";
  categories: CourseFormCategory[];
  /** Required in edit mode; ignored in create mode. */
  courseId?: string;
  initial?: CourseFormInitial;
}

/**
 * Create/edit course form (P6-03, spec §14.3). The client holds no
 * authorization and no pricing truth: it renders fields and relays raw
 * strings to the server action, which re-validates everything (money as a
 * plain string, kebab slugs, line lists) and re-authorizes ADMIN on every
 * submission. New courses always start DRAFT — publishing is a separate
 * audited decision on the detail page.
 */
export function CourseForm({ mode, categories, courseId, initial }: CourseFormProps) {
  const t = useTranslations("Admin.courses");
  const locale = useLocale();
  const router = useRouter();

  const [pricingModel, setPricingModel] = useState(initial?.pricingModel ?? "FREE");
  const [price, setPrice] = useState(
    initial?.price !== null && initial?.price !== undefined ? initial.price.toFixed(2) : "",
  );

  function onPricingChange(next: string) {
    setPricingModel(next);
    if (next === "FREE") setPrice("");
  }

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const input = {
      title: String(formData.get("title") ?? ""),
      slug: String(formData.get("slug") ?? ""),
      shortDescription: String(formData.get("shortDescription") ?? ""),
      description: String(formData.get("description") ?? ""),
      objectives: String(formData.get("objectives") ?? ""),
      prerequisites: String(formData.get("prerequisites") ?? ""),
      categoryId: String(formData.get("categoryId") ?? ""),
      instructorName: String(formData.get("instructorName") ?? ""),
      instructorBio: String(formData.get("instructorBio") ?? ""),
      level: String(formData.get("level") ?? ""),
      estimatedMinutes: String(formData.get("estimatedMinutes") ?? ""),
      language: String(formData.get("language") ?? ""),
      pricingModel: String(formData.get("pricingModel") ?? ""),
      price: String(formData.get("price") ?? ""),
    };

    if (mode === "create") {
      const result = await adminCreateCourseAction(input);
      if (result.ok) {
        router.push(`/${locale}/admin/courses/${result.courseId}`);
        router.refresh();
      }
      return result;
    }
    const result = await adminUpdateCourseAction(courseId, input);
    if (result.ok) {
      // Server data is the source of truth — refetch so the detail page
      // reflects the database, not client state.
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form action={formAction} className="grid gap-5" data-testid="admin-course-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-course-title">{t("formTitleLabel")}</Label>
          <Input
            id="admin-course-title"
            name="title"
            defaultValue={initial?.title}
            required
            minLength={2}
            maxLength={160}
            data-testid="admin-course-title-input"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-slug">{t("formSlugLabel")}</Label>
          <Input
            id="admin-course-slug"
            name="slug"
            defaultValue={initial?.slug}
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            minLength={2}
            maxLength={120}
            placeholder="course-slug"
            data-testid="admin-course-slug-input"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-course-short">{t("formShortLabel")}</Label>
        <Input
          id="admin-course-short"
          name="shortDescription"
          defaultValue={initial?.shortDescription}
          required
          minLength={10}
          maxLength={200}
          data-testid="admin-course-short-input"
        />
        <p className="text-muted-foreground text-xs">{t("formShortHint")}</p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-course-description">{t("formDescriptionLabel")}</Label>
        <Textarea
          id="admin-course-description"
          name="description"
          defaultValue={initial?.description}
          required
          minLength={20}
          maxLength={5000}
          rows={5}
          data-testid="admin-course-description-input"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-course-objectives">{t("formObjectivesLabel")}</Label>
          <Textarea
            id="admin-course-objectives"
            name="objectives"
            defaultValue={initial?.objectives.join("\n")}
            rows={4}
            data-testid="admin-course-objectives-input"
          />
          <p className="text-muted-foreground text-xs">{t("formListHint")}</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-prerequisites">{t("formPrerequisitesLabel")}</Label>
          <Textarea
            id="admin-course-prerequisites"
            name="prerequisites"
            defaultValue={initial?.prerequisites.join("\n")}
            rows={4}
            data-testid="admin-course-prerequisites-input"
          />
          <p className="text-muted-foreground text-xs">{t("formListHint")}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-course-category">{t("formCategoryLabel")}</Label>
          <select
            id="admin-course-category"
            name="categoryId"
            defaultValue={initial?.categoryId ?? ""}
            required
            className={selectClass}
            data-testid="admin-course-category-select"
          >
            <option value="">{t("formCategoryPlaceholder")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-instructor">{t("formInstructorLabel")}</Label>
          <Input
            id="admin-course-instructor"
            name="instructorName"
            defaultValue={initial?.instructorName}
            required
            minLength={2}
            maxLength={80}
            data-testid="admin-course-instructor-input"
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="admin-course-instructor-bio">{t("formInstructorBioLabel")}</Label>
        <Textarea
          id="admin-course-instructor-bio"
          name="instructorBio"
          defaultValue={initial?.instructorBio ?? ""}
          rows={2}
          maxLength={300}
          data-testid="admin-course-instructor-bio-input"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-2">
          <Label htmlFor="admin-course-level">{t("formLevelLabel")}</Label>
          <select
            id="admin-course-level"
            name="level"
            defaultValue={initial?.level ?? "BEGINNER"}
            className={selectClass}
            data-testid="admin-course-level-select"
          >
            {COURSE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t(`levels.${level}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-minutes">{t("formMinutesLabel")}</Label>
          <Input
            id="admin-course-minutes"
            name="estimatedMinutes"
            type="number"
            min={1}
            max={10000}
            step={1}
            defaultValue={initial?.estimatedMinutes ?? 60}
            required
            data-testid="admin-course-minutes-input"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-language">{t("formLanguageLabel")}</Label>
          <select
            id="admin-course-language"
            name="language"
            defaultValue={initial?.language ?? "en"}
            className={selectClass}
            data-testid="admin-course-language-select"
          >
            {ADMIN_COURSE_LANGUAGES.map((language) => (
              <option key={language} value={language}>
                {t(`languages.${language}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="admin-course-pricing">{t("formPricingLabel")}</Label>
          <select
            id="admin-course-pricing"
            name="pricingModel"
            value={pricingModel}
            onChange={(event) => onPricingChange(event.target.value)}
            className={selectClass}
            data-testid="admin-course-pricing-select"
          >
            {ADMIN_COURSE_PRICING_MODELS.map((model) => (
              <option key={model} value={model}>
                {t(`pricing.${model}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {pricingModel === "PREMIUM" ? (
        <div className="grid gap-2 sm:max-w-xs">
          <Label htmlFor="admin-course-price">{t("formPriceLabel")}</Label>
          <Input
            id="admin-course-price"
            name="price"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
            inputMode="decimal"
            autoComplete="off"
            placeholder="49.00"
            data-testid="admin-course-price-input"
          />
          <p className="text-muted-foreground text-xs">{t("formPriceHint")}</p>
        </div>
      ) : null}

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={isPending}
          data-testid={mode === "create" ? "admin-course-create-submit" : "admin-course-save"}
        >
          {isPending
            ? t(mode === "create" ? "creating" : "saving")
            : t(mode === "create" ? "createSubmit" : "save")}
        </Button>
        {state ? (
          state.ok ? (
            <span
              className="text-sm font-medium text-green-600"
              data-testid="admin-course-save-ok"
            >
              {t("savedOk")}
            </span>
          ) : (
            <span
              className="text-destructive text-sm font-medium"
              data-testid="admin-course-form-error"
            >
              {t(`errors.${state.error}`)}
            </span>
          )
        ) : null}
      </div>
    </form>
  );
}
