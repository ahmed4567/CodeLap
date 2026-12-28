import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft } from "lucide-react";

import { CategoryForm } from "@/components/admin/category-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "New category — Admin — CodeLap",
};

interface AdminCategoryNewPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * Admin create-category page (P6-03, spec §14.4). The server action
 * re-validates name, kebab slug (the catalog filters by it), description,
 * and ordering on every submission.
 */
export default async function AdminCategoryNewPage({ params }: AdminCategoryNewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.categories" });

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href="/admin/categories"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-category-new-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToCategories")}
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-category-new-title">
          {t("createTitle")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("createHelp")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t("createHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CategoryForm mode="create" />
        </CardContent>
      </Card>
    </div>
  );
}
