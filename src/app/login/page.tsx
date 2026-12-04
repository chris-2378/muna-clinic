import type { Metadata } from "next";

export const metadata: Metadata = { title: "Login · Muna" };

/**
 * PLACEHOLDER (Task A).
 * - UI, translations (EN/FR) and styling: Nemia (Checklist 2, "Login page").
 * - Email + password sign-in Server Action, deactivated-account check and
 *   redirect after login: Chris, branch feat/f9-auth (FR-9.1, FR-9.7).
 * There is no sign-up link: only the Admin creates accounts (FR-9.1).
 */
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-lg border border-zinc-300 p-6">
        <h1 className="text-2xl font-semibold">Muna</h1>
        <p className="mt-2 text-base">
          Sign-in is not wired up yet (feat/f9-auth).
        </p>
      </div>
    </main>
  );
}
