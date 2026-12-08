import { err, ok, type Result } from 'neverthrow';

import { FIRE_PUSH, NOTIFY } from '../../config/constants.js';
import { getFeedHealth } from '../../controllers/source.controller.js';
import type {
  DueTripRow,
  NewNotification,
  UnannouncedClosureRow,
  UnannouncedEarthquakeRow,
  UnannouncedFireRow,
  UnannouncedWarningRow,
} from '../../models/notification.model.js';
import { NotificationRepository } from '../../repositories/notification.repository.js';
import { UnannouncedRepository } from '../../repositories/unannounced.repository.js';
import { AlertSeverity } from '../../types/alert.js';
import type { NotificationReach } from '../../types/notification.js';
import { toIsoUtc, toMysqlUtcDatetime } from '../../utils/datetime.js';
import type { RequestError } from '../../utils/errors.js';
import createLogger from '../../utils/logger.js';
import { travelCheck } from '../assistant/resolvers/travel.js';
import type { Localised, SlotValue } from '../assistant/types.js';
import {
  closuresMessage,
  earthquakeMessage,
  firesMessage,
  tripMessage,
  warningMessage,
  type TripSignals,
} from './messages.js';

const logger = createLogger('@notifications.announce');

/**
 * Deciding what to tell people, and whom.
 *
 * Each function finds events nobody has been told about and queues one notification per event.
 * Sending is `deliver.ts`, so finding a warning never waits for an earlier one to go out.
 *
 * This is not an emergency alerting system. The state's own channels are authoritative and
 * reach people this app has never heard of (ALR-7).
 */

/** Lower is sent first (`notifications.rank`). */
const RANK = { EXTREME: 0, SEVERE: 1, EARTHQUAKE: 1, TRIP: 2, WARNING: 3, ROADS: 4, FIRES: 5 };

const HOUR_MS = 60 * 60 * 1000;

function hoursFrom(now: Date, hours: number): string {
  const at = new Date(now.getTime() + hours * HOUR_MS).toISOString();
  return toMysqlUtcDatetime(at) ?? at;
}

async function enqueueAll(
  notifications: readonly NewNotification[],
): Promise<Result<number, RequestError>> {
  let queued = 0;
  for (const notification of notifications) {
    const result = await NotificationRepository.enqueue(notification);
    if (result.isErr()) return err(result.error);
    if (result.value) queued += 1;
  }
  if (queued > 0) {
    logger.info('notifications queued', { queued, keys: notifications.map((n) => n.dedupeKey) });
  }
  return ok(queued);
}

/**
 * Extreme warnings go to everyone and severe ones to everyone covering the area; neither can
 * be switched off on its own (NTF-1). Anything milder is the reader's choice (NTF-2).
 */
function warningRouting(severity: string): Pick<NewNotification, 'reach' | 'rank' | 'channel'> {
  if (severity === AlertSeverity.Extreme.valueOf()) {
    return { reach: 'everyone', rank: RANK.EXTREME, channel: 'alerts' };
  }
  if (severity === AlertSeverity.Severe.valueOf()) {
    return { reach: 'area', rank: RANK.SEVERE, channel: 'alerts' };
  }
  return { reach: 'topic', rank: RANK.WARNING, channel: 'warnings' };
}

export function warningNotification(warning: UnannouncedWarningRow, now: Date): NewNotification {
  return {
    dedupeKey: `warning:${warning.id}`,
    topic: 'warnings',
    ...warningRouting(warning.severity),
    areaIds: warning.districts.map((district) => district.id),
    trip: null,
    ...warningMessage(warning),
    data: { alertId: warning.id, url: `/alerts/${warning.id}` },
    expiresAt: warning.expires_at ?? hoursFrom(now, NOTIFY.WARNING_WINDOW_HOURS),
  };
}

export async function announceWarnings(
  now: Date = new Date(),
): Promise<Result<number, RequestError>> {
  const warnings = await UnannouncedRepository.listWarnings();
  if (warnings.isErr()) return err(warnings.error);
  return enqueueAll(warnings.value.map((warning) => warningNotification(warning, now)));
}

export function earthquakeNotification(
  event: UnannouncedEarthquakeRow,
  now: Date,
): NewNotification {
  const strong = Number(event.magnitude) >= NOTIFY.EARTHQUAKE_EVERYONE_MAGNITUDE;
  const reach: NotificationReach = strong ? 'everyone' : 'topic';
  return {
    dedupeKey: `earthquake:${event.id}`,
    topic: 'earthquakes',
    reach,
    rank: RANK.EARTHQUAKE,
    channel: 'earthquakes',
    // Shaking is felt well beyond the district above the epicentre, so it is never narrowed.
    areaIds: [],
    trip: null,
    ...earthquakeMessage(event),
    data: { earthquakeId: event.id, url: '/seismic' },
    expiresAt: hoursFrom(now, NOTIFY.EARTHQUAKE_WINDOW_HOURS),
  };
}

/** One notification per district, whatever the number of closures. */
export function closureNotifications(
  closures: readonly UnannouncedClosureRow[],
  now: Date,
): NewNotification[] {
  const byDistrict = new Map<number, UnannouncedClosureRow[]>();
  for (const closure of closures) {
    const group = byDistrict.get(closure.district.id);
    if (group === undefined) byDistrict.set(closure.district.id, [closure]);
    else group.push(closure);
  }

  return [...byDistrict.values()].flatMap((group): NewNotification[] => {
    const district = group[0]?.district;
    if (district === undefined) return [];
    return [
      {
        dedupeKey: `roads:${district.id}:${Math.max(...group.map((closure) => closure.id))}`,
        topic: 'roads',
        reach: 'topic',
        rank: RANK.ROADS,
        channel: 'roads',
        areaIds: [district.id],
        trip: null,
        ...closuresMessage(district, group),
        data: { roadDistrict: district.slug, url: `/roads?district=${district.slug}` },
        expiresAt: hoursFrom(now, NOTIFY.ROAD_WINDOW_HOURS),
      },
    ];
  });
}

export function fireNotification(fire: UnannouncedFireRow, now: Date): NewNotification {
  return {
    dedupeKey: `fires:${fire.district.id}:${fire.latest_id}`,
    topic: 'fires',
    reach: 'topic',
    rank: RANK.FIRES,
    channel: 'fires',
    areaIds: [fire.district.id],
    trip: null,
    ...firesMessage(fire),
    data: { fireDistrict: fire.district.slug, url: '/map' },
    expiresAt: hoursFrom(now, FIRE_PUSH.WINDOW_HOURS),
  };
}

/** Earthquakes, highway closures and fires. One failing must not silence the others. */
export async function announceEvents(
  now: Date = new Date(),
): Promise<Result<number, RequestError>> {
  const [earthquakes, closures, fires] = await Promise.all([
    UnannouncedRepository.listEarthquakes(),
    UnannouncedRepository.listHighwayClosures(),
    UnannouncedRepository.listFireDistricts(),
  ]);
  const queued = await enqueueAll([
    ...earthquakes.unwrapOr([]).map((event) => earthquakeNotification(event, now)),
    ...closureNotifications(closures.unwrapOr([]), now),
    ...fires.unwrapOr([]).map((fire) => fireNotification(fire, now)),
  ]);
  if (queued.isErr()) return err(queued.error);

  const failed = [earthquakes, closures, fires].find((result) => result.isErr());
  return failed?.isErr() === true ? err(failed.error) : queued;
}

function text(slot: SlotValue | undefined): Localised {
  if (typeof slot === 'object') return slot;
  const value = String(slot ?? '');
  return { en: value, hi: value };
}

/** Never "none active" from a feed that has stopped: that would read as reassurance. */
const WARNINGS_UNCHECKED: Localised = {
  en: 'could not be checked just now',
  hi: 'अभी जाँची नहीं जा सकीं',
};

async function tripSignals(
  trip: DueTripRow,
  warningsAreCurrent: boolean,
  now: Date,
): Promise<Result<TripSignals, RequestError>> {
  const { slug, name_en: en, name_hi: hi } = trip.district;
  const check = await travelCheck({ district: { slug, name: { en, hi: hi ?? en } } }, now);
  if (check.isErr()) return err(check.error);
  return ok({
    warnings: warningsAreCurrent ? text(check.value.slots.alerts) : WARNINGS_UNCHECKED,
    weather: text(check.value.slots.weather),
    roads: text(check.value.slots.roads),
  });
}

export function tripNotification(trip: DueTripRow, signals: TripSignals): NewNotification {
  const departsAt = new Date(toIsoUtc(trip.departs_at) ?? trip.departs_at);
  // The day of departure on the Indian calendar; en-CA writes it as YYYY-MM-DD.
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(departsAt);
  return {
    dedupeKey: `trip:${trip.destination}:${trip.district.id}:${departsAt.getTime()}`,
    topic: 'trips',
    reach: 'trip',
    rank: RANK.TRIP,
    channel: 'trips',
    areaIds: [trip.district.id],
    trip: { destination: trip.destination, departsAt: trip.departs_at },
    ...tripMessage(trip, signals),
    data: {
      tripTo: trip.destination,
      tripDate: date,
      url: `/trip-check?to=${trip.destination}&date=${date}`,
    },
    expiresAt: trip.departs_at,
  };
}

/** A briefing a little over an hour before each saved departure (NTF-5). */
export async function announceTrips(now: Date = new Date()): Promise<Result<number, RequestError>> {
  const trips = await UnannouncedRepository.listDueTrips();
  if (trips.isErr()) return err(trips.error);
  if (trips.value.length === 0) return ok(0);

  const health = await getFeedHealth(now);
  const warningsAreCurrent =
    health.isOk() &&
    health.value.feeds.some((feed) => feed.key === 'sachet-ndma' && feed.status === 'ok');

  const notifications: NewNotification[] = [];
  for (const trip of trips.value) {
    const signals = await tripSignals(trip, warningsAreCurrent, now);
    // Left unqueued, so the next pass tries again.
    if (signals.isErr()) return err(signals.error);
    notifications.push(tripNotification(trip, signals.value));
  }
  return enqueueAll(notifications);
}
