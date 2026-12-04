/**
 * Server-side inactivity timeout (FR-9.6: 30 minutes on shared tablets).
 *
 * The proxy keeps a signed, HttpOnly "last activity" cookie bound to the user
 * id. A request with a missing, forged, foreign or expired cookie is treated
 * as a timed-out session: the Supabase session is signed out server-side, so
 * reopening the tablet cannot revive it. The client-side warning (W1) is
 * Nemia's part.
 *
 * Used by the proxy, so it must not import "server-only"; it reads only a
 * server env var (no NEXT_PUBLIC_ prefix, never inlined into the browser).
 * Uses Web Crypto so it runs in any runtime.
 */

export const ACTIVITY_COOKIE = "muna_activity";
export const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;

export const activityCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  // Browser lifetime only slightly above the limit; the signed timestamp is
  // what is enforced.
  maxAge: Math.ceil(INACTIVITY_LIMIT_MS / 1000) + 60,
};

function getSecret(): string | null {
  const secret = process.env.MUNA_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

const encoder = new TextEncoder();

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(data)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A fresh cookie value for this user, or null if the secret is not configured. */
export async function signActivity(userId: string, now = Date.now()): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const payload = `${userId}.${now}`;
  return `${payload}.${await hmac(secret, payload)}`;
}

/**
 * True only for a genuine cookie for this user, younger than the limit.
 * Fails closed: no secret configured means every session is treated as expired.
 */
export async function isActivityValid(
  value: string | undefined,
  userId: string,
  now = Date.now(),
): Promise<boolean> {
  const secret = getSecret();
  if (!secret || !value) return false;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  const [id, ts, sig] = parts;
  if (id !== userId) return false;
  const at = Number(ts);
  if (!Number.isSafeInteger(at) || at > now + 60_000 || now - at > INACTIVITY_LIMIT_MS) return false;
  return safeEqual(sig, await hmac(secret, `${id}.${ts}`));
}
