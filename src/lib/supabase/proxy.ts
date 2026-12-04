import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { LOGIN_PATH, isPublicPath } from "@/lib/auth/routes";
import { MOCK_SESSION_COOKIE, readMockRole } from "@/features/auth/mock-auth";

/**
 * Refreshes the Supabase session cookie and redirects signed-out users to
 * /login. Called from src/proxy.ts on every matched request.
 *
 * This is an optimistic, coarse check only. Authorization (role checks,
 * is_active, RLS) is enforced again in Server Components/Actions and in the
 * database (FR-9.3); never rely on this redirect alone.
 *
 * Fails closed: if Supabase is not configured, protected routes redirect to
 * /login rather than rendering.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const env = getPublicEnv();

  let response = NextResponse.next({ request });
  let isSignedIn = false;

  if (env) {
    const supabase = createServerClient(
      env.supabaseUrl,
      env.supabasePublishableKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet, headers) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );
            response = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            );
            // Prevent CDNs from caching responses that carry a session.
            Object.entries(headers).forEach(([key, value]) =>
              response.headers.set(key, value),
            );
          },
        },
      },
    );

    // getClaims() validates the JWT signature; do not trust getSession()
    // on the server. Do not run code between client creation and this call.
    const { data } = await supabase.auth.getClaims();
    isSignedIn = Boolean(data?.claims?.sub);
  }

  // Front-end development mock sign-in (Nemia). readMockRole() returns null
  // unless NODE_ENV is "development" AND NEXT_PUBLIC_USE_MOCK_AUTH=true, so
  // this never applies to a production build. See src/features/auth/mock-auth.ts.
  if (!isSignedIn && readMockRole(request.cookies.get(MOCK_SESSION_COOKIE)?.value)) {
    isSignedIn = true;
  }

  if (!isSignedIn && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    url.search = "";
    if (pathname !== "/") {
      url.searchParams.set("next", pathname);
    }
    return NextResponse.redirect(url);
  }

  // TODO(feat/f9-auth): redirect signed-in users away from /login, sign out
  // deactivated users (profiles.is_active = false, FR-9.7) and enforce the
  // 30-minute inactivity timeout on the server side (FR-9.6).

  return response;
}
