"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLoginLanguage, setMyLanguage } from "@/lib/actions/profile";
import { useI18n } from "@/lib/i18n/client";

/**
 * L-1 / SRS 6.8 language switch. Signed in: saved to the profile. On /login
 * (mode="login"): saved in a cookie until the user signs in.
 */
export function LanguageSwitch({ mode = "profile" }: { mode?: "profile" | "login" }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const next = locale === "en" ? "fr" : "en";

  return (
    <button
      type="button"
      disabled={pending}
      lang={next}
      aria-label={t("lang.switchLabel")}
      onClick={() =>
        startTransition(async () => {
          await (mode === "login" ? setLoginLanguage(next) : setMyLanguage(next));
          router.refresh();
        })
      }
      className="rounded border border-zinc-400 px-2 py-1"
    >
      {t("lang.switch")}
    </button>
  );
}
