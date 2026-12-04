import { Suspense } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { getIdleTimes } from "@/components/shell/idle-config";
import { requireUser } from "@/features/auth/session";
import { getMyPhoto } from "@/features/profile/data";
import { getMenuForRole } from "@/lib/nav";

/**
 * Layout for every signed-in page. The (app) route group adds no URL segment.
 *
 * App shell (Nemia): role-filtered sidebar, header with name, role, language
 * switch and logout, and the FR-9.6 idle timer.
 *
 * Kept from Chris's skeleton: the session is re-checked on the server here
 * (the proxy redirect is only optimistic), and the read sits behind <Suspense>
 * because Cache Components is enabled. Each page also calls requireAccess()
 * for its own role check, since layouts and pages render in parallel.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen flex-1 bg-sand" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const menu = getMenuForRole(user.role).map(({ key, href }) => ({ key, href }));
  const photo = await getMyPhoto();
  return (
    <AppShell user={{ fullName: user.fullName, role: user.role, photo }} menu={menu} idle={getIdleTimes()}>
      {children}
    </AppShell>
  );
}
