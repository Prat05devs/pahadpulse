import { useQuery, type QueryClient } from '@tanstack/react-query';

import { alertKeys } from '@/features/alerts/queries';
import { roadsKeys } from '@/features/roads/queries';
import { STALE_TIME } from '@/lib/query-client';

import { fetchLive } from './services';

const CHECK_EVERY_MS = 2 * 60 * 1000;
/** Spreads phones out, so thousands that opened on one notification do not ask together. */
const CHECK_JITTER_MS = 30 * 1000;

/**
 * Asks, in about a hundred bytes, whether any warning or closure has changed. Every two minutes
 * while the app is open and as soon as it returns to the foreground; never in the background.
 */
export function useLive() {
  return useQuery({
    queryKey: ['live'],
    queryFn: ({ signal }) => fetchLive(signal),
    staleTime: STALE_TIME.live,
    refetchInterval: () => CHECK_EVERY_MS + Math.random() * CHECK_JITTER_MS,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

/** Re-reads the warnings and closures on screen, and marks the rest to be read when opened. */
export async function refreshLiveData(queryClient: QueryClient): Promise<void> {
  await Promise.all(
    [alertKeys.all, [...roadsKeys.all, 'closures']].map((queryKey) =>
      // A read already under way is recent enough; starting it again only costs data.
      queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })
    )
  );
}
