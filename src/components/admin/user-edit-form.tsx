"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { adminUpdateUserAction } from "@/actions/admin-users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ADMIN_USER_ROLE_FILTERS } from "@/lib/validations/admin-users";

export interface UserEditFormProps {
  userId: string;
  initialName: string;
  initialRole: string;
  /** The viewer's own row — self-editing is rejected by the action. */
  isSelf: boolean;
}

/**
 * Edit form for name + role (P6-02). The client holds no authorization
 * logic: it only renders state and relays input to the server action, which
 * re-checks the ADMIN role, self-targeting, and the last-admin invariant on
 * every submission.
 */
export function UserEditForm({ userId, initialName, initialRole, isSelf }: UserEditFormProps) {
  const t = useTranslations("Admin.users");
  const router = useRouter();

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const result = await adminUpdateUserAction(formData.get("userId"), {
      name: formData.get("name"),
      role: formData.get("role"),
    });
    if (result.ok) {
      // Server data is the source of truth — refetch the route so the
      // table/detail reflects the database, not client state.
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form action={formAction} className="grid gap-4" data-testid="admin-user-edit-form">
      <input type="hidden" name="userId" value={userId} />

      <div className="grid gap-2">
        <label htmlFor="admin-user-name" className="text-sm font-medium">
          {t("editNameLabel")}
        </label>
        <Input
          id="admin-user-name"
          name="name"
          defaultValue={initialName}
          required
          minLength={2}
          maxLength={80}
          autoComplete="off"
          data-testid="admin-user-name-input"
        />
      </div>

      <div className="grid gap-2">
        <label htmlFor="admin-user-role" className="text-sm font-medium">
          {t("editRoleLabel")}
        </label>
        <select
          id="admin-user-role"
          name="role"
          defaultValue={initialRole}
          className={selectClass}
          data-testid="admin-user-role-select"
        >
          {ADMIN_USER_ROLE_FILTERS.map((role) => (
            <option key={role} value={role}>
              {t(`roles.${role}`)}
            </option>
          ))}
        </select>
      </div>

      {isSelf ? (
        <p className="text-muted-foreground text-sm" data-testid="admin-user-self-note">
          {t("selfNote")}
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending || isSelf} data-testid="admin-user-save">
          {isPending ? t("saving") : t("save")}
        </Button>
        {state ? (
          state.ok ? (
            <span className="text-sm font-medium text-green-600" data-testid="admin-user-save-ok">
              {t("savedOk")}
            </span>
          ) : (
            <span className="text-destructive text-sm font-medium" data-testid="admin-user-save-error">
              {t(`errors.${state.error}`)}
            </span>
          )
        ) : null}
      </div>
    </form>
  );
}
