'use client';

/**
 * FR-9.6 / W1 auto-logout on the client: a warning modal after 25 minutes
 * without activity, logout at 30. Activity in any open tab of the app counts
 * (shared through localStorage). Once the warning is showing, only "Stay
 * logged in" keeps the session, so a passer-by's accidental touch cannot.
 * The server-side 30-minute check is Chris's (TODO(Chris) in the PR).
 */
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Receptionist } from '@/components/illustrations';
import { Button, Modal } from '@/components/ui';
import { signOut } from '@/features/auth/actions';
import type { IdleTimes } from './idle-config';

const STORAGE_KEY = 'muna:last-activity';
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const WRITE_THROTTLE_MS = 5_000;

function readShared(): number {
  try {
    return Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeShared(time: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(time));
  } catch {
    // Private mode or storage full: this tab still tracks its own activity.
  }
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function IdleTimer({ warnAfterMs, logoutAfterMs }: IdleTimes) {
  const t = useTranslations('idle');
  const lastActivity = useRef(0);
  const lastWrite = useRef(0);
  const warningOpen = useRef(false);
  const loggingOut = useRef(false);
  const stayButton = useRef<HTMLButtonElement>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  const logout = useCallback(async () => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
      await signOut();
    } finally {
      // Full page load: clears every bit of patient data held in the browser.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is required to drop the client router cache of patient pages
      window.location.assign('/login?reason=idle');
    }
  }, []);

  const markActive = useCallback((force = false) => {
    if (warningOpen.current && !force) return;
    const now = Date.now();
    lastActivity.current = now;
    if (force || now - lastWrite.current > WRITE_THROTTLE_MS) {
      lastWrite.current = now;
      writeShared(now);
    }
  }, []);

  useEffect(() => {
    markActive(true);
    const onActivity = () => markActive();
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));

    const tick = window.setInterval(() => {
      const last = Math.max(lastActivity.current, readShared());
      // Another tab was active: count it, and close our warning.
      if (last > lastActivity.current) lastActivity.current = last;
      const idle = Date.now() - last;

      if (idle >= logoutAfterMs) {
        void logout();
      } else if (idle >= warnAfterMs) {
        warningOpen.current = true;
        setRemainingMs(logoutAfterMs - idle);
      } else if (warningOpen.current) {
        warningOpen.current = false;
        setRemainingMs(null);
      }
    }, 1_000);

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity));
      window.clearInterval(tick);
    };
  }, [logout, markActive, warnAfterMs, logoutAfterMs]);

  const stay = () => {
    warningOpen.current = false;
    setRemainingMs(null);
    markActive(true);
  };

  const open = remainingMs !== null;
  const minutesLeft = Math.max(1, Math.ceil((remainingMs ?? 0) / 60_000));

  return (
    <Modal
      open={open}
      onClose={stay}
      dismissible={false}
      role="alertdialog"
      size="sm"
      initialFocusRef={stayButton}
      illustration={<Receptionist pose="clock" size={140} />}
      title={t('title')}
      description={t('message', { minutes: minutesLeft })}
      footer={
        <>
          <Button variant="ghost" onClick={() => void logout()}>
            {t('logoutNow')}
          </Button>
          <Button ref={stayButton} onClick={stay}>
            {t('stayLoggedIn')}
          </Button>
        </>
      }
    >
      <p className="text-center font-mono text-3xl text-forest" aria-hidden="true">
        {t('countdown', { time: formatCountdown(remainingMs ?? 0) })}
      </p>
    </Modal>
  );
}
