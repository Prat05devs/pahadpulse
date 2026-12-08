import { z } from 'zod';

import { apiClient } from '@/lib/api';

const LiveSchema = z.object({
  /** Changes whenever the warnings or road closures in force change. */
  version: z.string().min(1),
  /** False when the national warning feed has gone quiet, so an empty list proves nothing. */
  warningsCurrent: z.boolean(),
});

export type Live = z.infer<typeof LiveSchema>;

export function fetchLive(signal?: AbortSignal): Promise<Live> {
  return apiClient.get('/live', LiveSchema, { signal });
}
