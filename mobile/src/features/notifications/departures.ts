const HOUR_MS = 60 * 60 * 1000;

/** The briefing goes out 75 minutes before leaving, so a nearer departure could miss it. */
const MIN_NOTICE_MS = 2 * HOUR_MS;

/** Every whole hour of an Indian calendar day (`YYYY-MM-DD`) that can still be briefed. */
export function departureTimes(date: string, now: Date): string[] {
  const midnight = Date.parse(`${date}T00:00:00+05:30`);
  return Array.from({ length: 24 }, (_, hour) => midnight + hour * HOUR_MS)
    .filter((time) => time - now.getTime() >= MIN_NOTICE_MS)
    .map((time) => new Date(time).toISOString());
}

/** Whether an instant falls on that Indian calendar day. */
export function isOnDate(instant: string, date: string): boolean {
  const offset = Date.parse(instant) - Date.parse(`${date}T00:00:00+05:30`);
  return offset >= 0 && offset < 24 * HOUR_MS;
}
