"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { mainNav } from "@/config/nav";
import { Link } from "@/i18n/navigation";

export function MobileNav() {
  const t = useTranslations("Nav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label={t("openMenu")}>
          <Menu aria-hidden className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72">
        <SheetHeader>
          <SheetTitle>{t("menu")}</SheetTitle>
        </SheetHeader>
        <nav className="flex flex-col gap-1 px-4">
          {mainNav.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => setOpen(false)}
              className="hover:bg-accent rounded-md px-3 py-2 text-sm font-medium"
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-2 px-4">
          <Button asChild variant="outline">
            <Link href="/login" onClick={() => setOpen(false)}>
              {t("login")}
            </Link>
          </Button>
          <Button asChild>
            <Link href="/register" onClick={() => setOpen(false)}>
              {t("signUp")}
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
