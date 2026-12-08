import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { refreshLiveData, useLive } from '../hooks';

/**
 * Keeps warnings and closures current on every screen without re-reading them on a timer.
 *
 * Losing the server counts as a change, and so does reaching it again: the re-read then fails,
 * and the screens say they are showing saved information instead of still claiming to be live.
 */
export function LiveRefresh() {
  const queryClient = useQueryClient();
  const { data, isError } = useLive();
  const state = isError ? 'unreachable' : data?.version;
  const seen = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (state === undefined) return;
    if (seen.current !== undefined && seen.current !== state) {
      void refreshLiveData(queryClient);
    }
    seen.current = state;
  }, [state, queryClient]);

  return null;
}
