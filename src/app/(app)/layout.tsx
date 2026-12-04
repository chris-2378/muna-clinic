import { Suspense } from "react";
import Link from "next/link";
import { requireSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/actions/auth";
import { menuFor } from "@/lib/auth/nav";
import { I18nProvider } from "@/lib/i18n/client";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { LanguageSwitch } from "@/components/language-switch";

/**
 * Layout for every signed-in page. The (app) route group adds no URL segment.
 *
 * Functional, responsive shell: role menu, name, language switch, logout.
 * Nemia owns the visual design; keep menuFor(), I18nProvider, LanguageSwitch
 * and the signOut action. The session read sits behind <Suspense> because
 * Cache Components is enabled; the server re-checks the session (active
 * profile) here, and every page re-checks its role with requireRouteRole().
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await requireSessionUser();
  const t = createTranslator(getMessages(user.language));

  return (
    <I18nProvider locale={user.language}>
      <div className="flex flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-zinc-300 px-4 py-3 sm:px-6">
          <span className="font-semibold">{t("common.appName")}</span>
          <nav aria-label={t("nav.menu")} className="flex flex-wrap gap-x-4 gap-y-1">
            {menuFor(user.role).map((m) => (
              <Link key={m.href} href={m.href} className="underline-offset-4 hover:underline">
                {t(m.label)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <span>
              {user.fullName} · {t(`roles.${user.role}`)}
            </span>
            <LanguageSwitch />
            <form action={signOut}>
              <button type="submit" className="rounded border border-zinc-400 px-3 py-1">
                {t("common.logout")}
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </I18nProvider>
  );
}
