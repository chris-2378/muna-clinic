import type { Metadata } from "next";
import Link from "next/link";
import { requireRouteRole } from "@/lib/auth/session";
import { menuFor } from "@/lib/auth/nav";
import { createTranslator, getMessages } from "@/lib/i18n/messages";

export const metadata: Metadata = { title: "Dashboard · Muna" };

/**
 * Role-specific home (SRS §10). Shortcuts to the screens the role may open.
 * Queue counts and alerts arrive with F2/F5; the layout is Nemia's.
 */
export default async function DashboardPage() {
  const user = await requireRouteRole("/dashboard", "profile");
  const t = createTranslator(getMessages(user.language));
  const shortcuts = menuFor(user.role).filter((m) => m.href !== "/dashboard");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("dashboard.title")}</h1>
      <p>{t("dashboard.welcome", { name: user.fullName })}</p>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="block rounded border border-zinc-300 p-4 hover:bg-zinc-50">
              {t(s.label)}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
