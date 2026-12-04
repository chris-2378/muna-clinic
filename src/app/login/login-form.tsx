"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, type SignInState } from "@/lib/actions/auth";
import { useI18n } from "@/lib/i18n/client";

/**
 * Functional sign-in form (FR-9.1). Nemia restyles it; keep the field names
 * (email, password, next) and the signIn action.
 */
export function LoginForm() {
  const { t } = useI18n();
  const params = useSearchParams();
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, undefined);
  const timedOut = params.get("reason") === "timeout";

  return (
    <form action={action} className="mt-4 flex flex-col gap-3">
      {timedOut && !state?.error && (
        <p role="status" className="text-sm">{t("login.timeout")}</p>
      )}
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <label className="flex flex-col gap-1">
        <span>{t("login.email")}</span>
        <input name="email" type="email" autoComplete="username" required
               className="rounded border border-zinc-400 px-3 py-2" />
      </label>
      <label className="flex flex-col gap-1">
        <span>{t("login.password")}</span>
        <input name="password" type="password" autoComplete="current-password" required
               className="rounded border border-zinc-400 px-3 py-2" />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error === "UNAVAILABLE" ? t("login.unavailable") : t("login.invalid")}
        </p>
      )}
      <button type="submit" disabled={pending}
              className="rounded bg-zinc-900 px-3 py-2 text-white disabled:opacity-50">
        {pending ? t("login.submitting") : t("login.submit")}
      </button>
    </form>
  );
}
