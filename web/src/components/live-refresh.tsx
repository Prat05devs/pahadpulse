'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';

import { apiClient } from '@/lib/api';

const CHECK_MS = 2 * 60 * 1000;
/** Spreads tabs out, so thousands opened by one piece of news do not ask together. */
const JITTER_MS = 30 * 1000;

/**
 * The site's own page and data caches last a minute and hand out the old copy once more while
 * they renew it. So one refresh can miss a change; these together cannot.
 */
const REFRESH_AFTER_MS = [0, 60 * 1000, 75 * 1000];

/** Older than the caches allow: nobody had opened the page for a while, so it needs renewing. */
const OLD_PAGE_MS = 90 * 1000;

const LiveSchema = z.object({ version: z.string().min(1) });

/**
 * Keeps a page of live information current while someone has it open.
 *
 * Asks the API, in about a hundred bytes, whether any warning or closure has changed, and
 * re-reads the page only if so. Every two minutes while the tab is visible, and at once when a
 * reader comes back to it. Scroll position, filters and the map's view are kept. A hidden tab
 * asks for nothing.
 */
export function LiveRefresh({ renderedAt }: { renderedAt: number }) {
  const router = useRouter();
  const firstRenderedAt = useRef(renderedAt);

  useEffect(() => {
    let seen: string | null = null;
    let nextCheckAt = 0;
    let refreshes: ReturnType<typeof setTimeout>[] = [];

    const refresh = () => {
      refreshes.forEach(clearTimeout);
      refreshes = REFRESH_AFTER_MS.map((delay) =>
        setTimeout(() => {
          router.refresh();
        }, delay)
      );
    };
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() < nextCheckAt) return;
      nextCheckAt = Date.now() + CHECK_MS + Math.random() * JITTER_MS;
      try {
        const { version } = await apiClient.get('/live', LiveSchema, { cache: 'no-store' });
        if (seen !== null && seen !== version) refresh();
        seen = version;
      } catch {
        // The page keeps what it has; the next check tries again.
      }
    };
    const checkNow = () => void check();

    if (Date.now() - firstRenderedAt.current > OLD_PAGE_MS) refresh();
    checkNow();
    const timer = setInterval(checkNow, 15 * 1000);
    document.addEventListener('visibilitychange', checkNow);
    return () => {
      clearInterval(timer);
      refreshes.forEach(clearTimeout);
      document.removeEventListener('visibilitychange', checkNow);
    };
  }, [router]);

  return null;
}
