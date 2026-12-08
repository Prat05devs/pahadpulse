/** What a reader can switch on or off. `trips` is separate: it is asked for trip by trip. */
export const SELECTABLE_TOPICS = ['warnings', 'roads', 'earthquakes', 'fires'] as const;
export type SelectableTopic = (typeof SELECTABLE_TOPICS)[number];

export type NotificationTopic = SelectableTopic | 'trips';

/**
 * Who a notification goes to (NTF-1, NTF-2).
 *
 * - `everyone`: every device with notifications on
 * - `area`: devices covering the area, whatever topics they chose
 * - `topic`: devices covering the area that also chose the topic
 * - `trip`: devices that saved that departure
 */
export type NotificationReach = 'everyone' | 'area' | 'topic' | 'trip';

/**
 * Android channel ids, as the app creates them (mobile `features/notifications/channels.ts`).
 * `alerts` is the only one an app older than notification choices has.
 */
export type NotificationChannel = 'alerts' | NotificationTopic;
