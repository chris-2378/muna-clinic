'use client';

/**
 * FR-2.6: keeps a live screen (queue, worklists) up to date by re-rendering
 * it from the server every few seconds while the tab is visible. Polling is
 * used instead of database change feeds because API roles cannot read the
 * tables directly (all reads go through role-checked functions).
 */
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);
  return null;
}
