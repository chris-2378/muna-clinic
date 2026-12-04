/**
 * FR-9.6 / W1: warning after 25 minutes without activity, logout at 30.
 * For testing in development only, NEXT_PUBLIC_IDLE_TIMEOUT_SECONDS shortens
 * the logout time (the warning then shows for the last sixth of it). It is
 * ignored in production builds.
 */
const MINUTE = 60_000;

export interface IdleTimes {
  warnAfterMs: number;
  logoutAfterMs: number;
}

export function getIdleTimes(): IdleTimes {
  const testSeconds = Number(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_SECONDS);
  if (process.env.NODE_ENV === 'development' && Number.isFinite(testSeconds) && testSeconds >= 12) {
    const logoutAfterMs = testSeconds * 1000;
    return { warnAfterMs: Math.round((logoutAfterMs * 5) / 6), logoutAfterMs };
  }
  return { warnAfterMs: 25 * MINUTE, logoutAfterMs: 30 * MINUTE };
}
