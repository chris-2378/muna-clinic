import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { RoleCharacter } from "@/components/illustrations";
import { Stagger, StaggerItem } from "@/components/motion/Motion";
import { NAV_ICONS } from "@/components/shell/nav-icons";
import { Card, SHORTCUT_TONES, ShortcutCard } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { getMenuForRole } from "@/lib/nav";
import type { NavKey } from "@/lib/nav";

export const metadata: Metadata = { title: "Dashboard · Muna" };

/** Short descriptions exist only for the screens that are built. */
const DESCRIPTION_KEYS: Partial<Record<NavKey, "patients" | "registerPatient">> = {
  patients: "patients",
  registerPatient: "registerPatient",
};

/** /dashboard: role greeting with the role's character, and shortcuts to the role's pages (SRS 10). */
export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const user = await requireAccess("/dashboard");
  const t = await getTranslations();
  const shortcuts = getMenuForRole(user.role).filter((item) => item.key !== "dashboard");
  const firstName = user.fullName.split(" ").at(-1) ?? user.fullName;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <Card tone="mint" className="flex flex-col-reverse items-center gap-4 overflow-hidden p-6 sm:flex-row sm:p-8">
        <div className="flex-1">
          <h1 className="text-4xl text-forest md:text-5xl">{t("dashboard.welcome", { name: firstName })}</h1>
          <p className="mt-3 text-lg text-ink">{t("dashboard.role", { role: t(`roles.${user.role}`) })}</p>
        </div>
        <RoleCharacter role={user.role} size={180} className="shrink-0" />
      </Card>

      <section aria-labelledby="shortcuts-title" className="flex flex-col gap-4">
        <h2 id="shortcuts-title" className="text-2xl font-bold text-forest">
          {t("dashboard.shortcuts")}
        </h2>
        {shortcuts.length === 0 ? (
          <p className="text-ink-muted">{t("dashboard.noShortcuts")}</p>
        ) : (
          <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shortcuts.map((item, index) => {
              const descriptionKey = DESCRIPTION_KEYS[item.key];
              return (
                <StaggerItem key={item.key}>
                  <ShortcutCard
                    href={item.href}
                    title={t(`nav.${item.key}`)}
                    description={descriptionKey ? t(`dashboard.descriptions.${descriptionKey}`) : undefined}
                    icon={NAV_ICONS[item.key]}
                    tone={SHORTCUT_TONES[(index + 1) % SHORTCUT_TONES.length]}
                  />
                </StaggerItem>
              );
            })}
          </Stagger>
        )}
      </section>
    </div>
  );
}
