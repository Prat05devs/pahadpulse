import { z } from 'zod';

import { apiClient } from '@/lib/api';
import type { Language, NotificationTopic } from '@/stores';

/**
 * The device registry: where to send a notification, and which ones this phone asked for.
 *
 * No account and nothing that names a person. The phone holds the choices and sends all of
 * them each time, replacing what the server had. Unregistering deletes the row and its trips,
 * so switching notifications off is a deletion rather than a flag the server keeps.
 */
const AckSchema = z.null();

export interface RegisterDeviceInput {
  token: string;
  platform: 'ios' | 'android';
  language: Language;
  preferences: {
    topics: NotificationTopic[];
    /** District slugs, or null for all of Uttarakhand. */
    districts: string[] | null;
  };
  trips: { destination: string; district: string; departsAt: string }[];
}

export async function registerDevice(input: RegisterDeviceInput): Promise<void> {
  await apiClient.post('/devices', input, AckSchema);
}

export async function unregisterDevice(token: string): Promise<void> {
  await apiClient.post('/devices/unregister', { token }, AckSchema);
}
