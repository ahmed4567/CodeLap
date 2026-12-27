"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Ban, RotateCcw } from "lucide-react";

import { adminSetUserStatusAction } from "@/actions/admin-users";
import { Button } from "@/components/ui/button";

export interface UserStatusActionsProps {
  userId: string;
  currentStatus: "ACTIVE" | "SUSPENDED";
  isSelf: boolean;
}

/**
 * Suspend / restore controls (P6-02). All authorization lives in the server
 * action (ADMIN-only, no self-suspension, last-admin protected); this client
 * only renders state and refreshes the route after the server confirms.
 */
export function UserStatusActions({ userId, currentStatus, isSelf }: UserStatusActionsProps) {
  const t = useTranslations("Admin.users");
  const router = useRouter();
  const [pending, setPending] = useState<null | "SUSPENDED" | "ACTIVE">(null);
  const [message, setMessage] = useState<
    { ok: true; text: string } | { ok: false; text: string } | null
  >(null);

  async function run(status: "ACTIVE" | "SUSPENDED") {
    setPending(status);
    setMessage(null);
    const result = await adminSetUserStatusAction(userId, status);
    setPending(null);
    if (result.ok) {
      setMessage({ ok: true, text: status === "SUSPENDED" ? t("suspendedOk") : t("restoredOk") });
      router.refresh();
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="admin-user-status-actions">
      {currentStatus === "ACTIVE" ? (
        <Button
          variant="outline"
          onClick={() => run("SUSPENDED")}
          disabled={pending !== null || isSelf}
          data-testid="admin-user-suspend"
        >
          <Ban aria-hidden className="h-4 w-4" />
          {pending === "SUSPENDED" ? t("suspending") : t("suspend")}
        </Button>
      ) : (
        <Button
          variant="outline"
          onClick={() => run("ACTIVE")}
          disabled={pending !== null || isSelf}
          data-testid="admin-user-restore"
        >
          <RotateCcw aria-hidden className="h-4 w-4" />
          {pending === "ACTIVE" ? t("restoring") : t("restore")}
        </Button>
      )}

      {isSelf ? (
        <span className="text-muted-foreground text-sm" data-testid="admin-user-status-self-note">
          {t("selfNote")}
        </span>
      ) : null}

      {message ? (
        <span
          className={message.ok ? "text-sm font-medium text-green-600" : "text-destructive text-sm font-medium"}
          data-testid={message.ok ? "admin-user-status-ok" : "admin-user-status-error"}
        >
          {message.text}
        </span>
      ) : null}
    </div>
  );
}
