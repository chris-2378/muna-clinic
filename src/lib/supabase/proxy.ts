import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { HOME_PATH, LOGIN_PATH, isPublicPath } from "@/lib/auth/routes";
import {
  ACTIVITY_COOKIE,
  activityCookieOptions,
  isActivityValid,
  signActivity,
} from "@/lib/auth/activity";

/**
 * Refreshes the Supabase session cookie, enforces the 30-minute inactivity
 * timeout (FR-9.6) and redirects signed-out users to /login. Called from
 * src/proxy.ts on every matched request.
 *
 * This is a coarse first layer. Role checks and is_active (FR-9.7) are
 * enforced again in server code (src/lib/auth/session.ts) and in the database
 * (FR-9.3); never rely on this redirect alone.
 *
 * Fails closed: if Supabase or the session secret is not configured, protected
 * routes redirect to /login rather than rendering.
 */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const env = getPublicEnv();

  let response = NextResponse.next({ request });

  if (!env) {
    return isPublicPath(pathname) ? response : redirectToLogin(request, response);
  }

  const supabase = createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Prevent CDNs from caching responses that carry a session.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // getClaims() validates the JWT signature; do not trust getSession() on the
  // server. Do not run code between client creation and this call.
  const { data } = await supabase.auth.getClaims();
  const userId = typeof data?.claims?.sub === "string" ? data.claims.sub : null;

  if (!userId) {
    if (request.cookies.has(ACTIVITY_COOKIE)) response.cookies.delete(ACTIVITY_COOKIE);
    return isPublicPath(pathname) ? response : redirectToLogin(request, response);
  }

  // FR-9.6: a session idle for more than 30 minutes is ended server-side.
  const active = await isActivityValid(request.cookies.get(ACTIVITY_COOKIE)?.value, userId);
  if (!active) {
    await supabase.auth.signOut({ scope: "local" });
    response.cookies.delete(ACTIVITY_COOKIE);
    if (isPublicPath(pathname)) return response;
    return redirectToLogin(request, response, "idle"); // shown by the login page notice
  }

  const fresh = await signActivity(userId);
  if (fresh) response.cookies.set(ACTIVITY_COOKIE, fresh, activityCookieOptions);

  if (pathname === LOGIN_PATH) {
    return withCookies(NextResponse.redirect(new URL(HOME_PATH, request.url)), response);
  }
  return response;
}

function redirectToLogin(request: NextRequest, carry: NextResponse, reason?: string) {
  const url = request.nextUrl.clone();
  const { pathname } = request.nextUrl;
  url.pathname = LOGIN_PATH;
  url.search = "";
  if (pathname !== "/" && pathname !== LOGIN_PATH) url.searchParams.set("next", pathname);
  if (reason) url.searchParams.set("reason", reason);
  return withCookies(NextResponse.redirect(url), carry);
}

/** Copies cookie changes (session refresh or sign-out) onto a redirect. */
function withCookies(target: NextResponse, source: NextResponse) {
  source.cookies.getAll().forEach((c) => target.cookies.set(c));
  source.headers.forEach((value, key) => {
    if (key.toLowerCase() === "cache-control" || key.toLowerCase() === "expires" || key.toLowerCase() === "pragma") {
      target.headers.set(key, value);
    }
  });
  return target;
}
