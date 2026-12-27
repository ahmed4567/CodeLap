"use client";

import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { signOutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { mainNav } from "@/config/nav";
import { Link } from "@/i18n/navigation";

interface MobileNavProps {
  isAuthenticated: boolean;
  userName: string | null;
  isAdmin: boolean;
}

export function MobileNav({ isAuthenticated, userName, isAdmin }: MobileNavProps) {
  const t = useTranslations("Nav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("openMenu")}
          className="rounded-full text-[#15123f]"
        >
          <Menu className="size-6" />
        </Button>
      </SheetTrigger>

      <SheetContent side="right" className="w-[300px] bg-[#faf8ef]">
        <SheetHeader>
          <SheetTitle className="text-xl font-extrabold text-[#15123f]">
            Edura<span className="text-orange-500">.</span>
          </SheetTitle>
        </SheetHeader>

        <nav className="mt-8 flex flex-col gap-2 px-4">
          {mainNav.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-3 text-sm font-medium text-gray-800 transition-colors hover:bg-white hover:text-[#2925df]"
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>

        <div className="mt-8 flex flex-col gap-3 px-4">
          {isAdmin && (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-[#2925df] px-3 py-3 text-sm font-medium text-white transition-colors hover:bg-[#1714bd]"
            >
              {t("admin")}
            </Link>
          )}
          {isAuthenticated ? (
            <>
              {userName && <p className="px-3 text-sm font-medium text-gray-800">{userName}</p>}
              <form action={signOutAction}>
                <Button type="submit" variant="outline" className="w-full rounded-full">
                  {t("signOut")}
                </Button>
              </form>
            </>
          ) : (
            <>
              <Button asChild variant="outline" className="rounded-full">
                <Link href="/login" onClick={() => setOpen(false)}>
                  {t("login")}
                </Link>
              </Button>

              <Button asChild className="rounded-full bg-[#2925df] hover:bg-[#1714bd]">
                <Link href="/register" onClick={() => setOpen(false)}>
                  {t("signUp")}
                </Link>
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
