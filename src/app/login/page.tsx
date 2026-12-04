import type { Metadata } from "next";
import { Suspense } from "react";
import { isMockAuthEnabled } from "@/features/auth/mock-auth";
import { LoginHero } from "@/features/auth/LoginHero";
import { LoginPanel } from "@/features/auth/LoginPanel";
import type { LoginNotice } from "@/features/auth/LoginPanel";
import { HOME_PATH } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Login · Muna" };

/**
 * /login (FR-9.1). Hero 55% + form 45% on desktop and tablet landscape;
 * stacked (compact hero first) on tablet portrait so the form is visible
 * without scrolling. There is no sign-up link: only the Admin creates
 * accounts (FR-9.1). Sign-in goes through src/features/auth/session.ts.
 */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  const mockAuth = isMockAuthEnabled();
  return (
    <main className="grid min-h-screen grid-rows-[auto_1fr] bg-white lg:grid-cols-[55fr_45fr] lg:grid-rows-none">
      <LoginHero className="lg:min-h-screen" />
      <Suspense fallback={<LoginPanel redirectTo={HOME_PATH} notice={null} mockAuth={mockAuth} />}>
        <LoginPanelFromParams searchParams={searchParams} mockAuth={mockAuth} />
      </Suspense>
    </main>
  );
}

async function LoginPanelFromParams({
  searchParams,
  mockAuth,
}: {
  searchParams: PageProps<"/login">["searchParams"];
  mockAuth: boolean;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  const notice: LoginNotice = reason === "idle" ? "idle" : reason === "signedOut" ? "signedOut" : null;
  return <LoginPanel redirectTo={safeRedirect(next)} notice={notice} mockAuth={mockAuth} />;
}

/** Only same-site paths ("/patients"), never "//evil.example" or full URLs (open redirect). */
function safeRedirect(next: string | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return HOME_PATH;
  return next;
}
