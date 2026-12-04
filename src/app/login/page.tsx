import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { I18nProvider } from "@/lib/i18n/client";
import { createTranslator, getMessages, isLocale, LOCALE_COOKIE } from "@/lib/i18n/messages";
import { LanguageSwitch } from "@/components/language-switch";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Login · Muna" };

/**
 * /login (SRS §10): email + password, language switch. No sign-up link: only
 * the Admin creates accounts (FR-9.1). Signed-in users are redirected to the
 * dashboard by the proxy. Visual design: Nemia.
 */
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-sm rounded-lg border border-zinc-300 p-6">
        <Suspense fallback={<h1 className="text-2xl font-semibold">Muna</h1>}>
          <LocalizedLogin />
        </Suspense>
      </div>
    </main>
  );
}

async function LocalizedLogin() {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(c) ? c : "en";
  const t = createTranslator(getMessages(locale));
  return (
    <I18nProvider locale={locale}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t("common.appName")}</h1>
        <LanguageSwitch mode="login" />
      </div>
      <h2 className="mt-2 text-lg">{t("login.title")}</h2>
      <LoginForm />
    </I18nProvider>
  );
}
