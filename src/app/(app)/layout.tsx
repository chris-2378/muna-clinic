import { Suspense } from "react";
import { requireSessionUser } from "@/lib/auth/session";

/**
 * Layout for every signed-in page. The (app) route group adds no URL segment.
 *
 * PLACEHOLDER (Task A): Nemia replaces this with the app shell (role-based
 * sidebar, header with name, language switch and logout). The session read
 * sits behind <Suspense> because Cache Components is enabled: reading cookies
 * outside a boundary is a build error.
 */
export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-zinc-300 px-6 py-3">
        <Suspense fallback={<span>Muna</span>}>
          <SignedInAs />
        </Suspense>
      </header>
      <Suspense fallback={null}>
        <Guarded>{children}</Guarded>
      </Suspense>
    </div>
  );
}

async function SignedInAs() {
  const user = await requireSessionUser();
  return <span>Muna · {user.email}</span>;
}

/**
 * Server-side guard: the proxy redirect is only optimistic, so every
 * signed-in page re-checks the session here before rendering.
 * TODO(feat/f9-auth): also check the role against ROUTE_ROLES.
 */
async function Guarded({ children }: { children: React.ReactNode }) {
  await requireSessionUser();
  return <main className="flex-1 p-6">{children}</main>;
}
