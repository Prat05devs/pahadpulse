import type { Href } from 'expo-router';
import { z } from 'zod';

const SlugSchema = z.string().regex(/^[a-z0-9-]{1,64}$/);
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Native code may hand a number back as a string. */
const IdSchema = z
  .union([z.number(), z.string().regex(/^\d+$/).transform(Number)])
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER));

/** Each kind of notification, by the one key that identifies it, and the screen it opens. */
const TapSchema = z.union([
  z.object({ alertId: IdSchema }).transform(({ alertId }): Href => ({
    pathname: '/alerts/[id]',
    params: { id: String(alertId) },
  })),
  z
    .object({ tripTo: SlugSchema, tripDate: DateSchema })
    .transform(({ tripTo, tripDate }): Href => ({
      pathname: '/trip-check',
      params: { to: tripTo, date: tripDate },
    })),
  z.object({ roadDistrict: SlugSchema }).transform(({ roadDistrict }): Href => ({
    pathname: '/roads',
    params: { district: roadDistrict },
  })),
  z
    .object({ earthquakeId: z.union([z.string(), z.number()]) })
    .transform((): Href => '/seismic'),
  // Detections are a cluster of points, not one record, so the map is where they are shown.
  z.object({ fireDistrict: SlugSchema }).transform((): Href => '/map'),
]);

/**
 * The screen a tapped notification opens, or null for data this version does not know.
 *
 * Built from the validated ids, never from a path in the payload: a notification is a network
 * message like any other (N5).
 */
export function notificationRoute(data: unknown): Href | null {
  const parsed = TapSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
