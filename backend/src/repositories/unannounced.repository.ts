import { err, ok, type Result } from 'neverthrow';

import { FIRE_PUSH, NOTIFY } from '../config/constants.js';
import { db } from '../database/db.js';
import { ALERT_AREAS_TABLE, ALERTS_TABLE } from '../models/alert.model.js';
import { AREAS_TABLE } from '../models/area.model.js';
import { DEVICE_TRIPS_TABLE } from '../models/device.model.js';
import { FIRE_DETECTIONS_TABLE } from '../models/fire.model.js';
import {
  NOTIFICATIONS_TABLE,
  type DueTripRow,
  type UnannouncedClosureRow,
  type UnannouncedEarthquakeRow,
  type UnannouncedFireRow,
  type UnannouncedWarningRow,
} from '../models/notification.model.js';
import { ROAD_CLOSURES_TABLE } from '../models/road-closure.model.js';
import { SEISMIC_EVENTS_TABLE } from '../models/seismic.model.js';
import { SOURCES_TABLE } from '../models/source.model.js';
import { describeError } from '../utils/describe-error.js';
import { ERRORS, type RequestError } from '../utils/errors.js';
import createLogger from '../utils/logger.js';

const logger = createLogger('@unannounced.repository');

const NOW = `(now() AT TIME ZONE 'utc')`;

/** The district as one JSON object, shaped like `DistrictName`. */
const DISTRICT = `json_build_object(
  'id', ar.id, 'slug', ar.slug, 'name_en', ar.name_en, 'name_hi', ar.name_hi
)`;

/**
 * What has happened that nobody has been told about: each list is recent events with no row in
 * `notifications`.
 *
 * Every query requires `may_redistribute`. DS-6 applies to a lock screen exactly as it does to
 * the API: a source we may not republish is not republished as a notification either.
 */
export interface IUnannouncedRepository {
  listWarnings(): Promise<Result<UnannouncedWarningRow[], RequestError>>;
  listEarthquakes(): Promise<Result<UnannouncedEarthquakeRow[], RequestError>>;
  /** New highway closures, ordered so that each district's are together. */
  listHighwayClosures(): Promise<Result<UnannouncedClosureRow[], RequestError>>;
  listFireDistricts(): Promise<Result<UnannouncedFireRow[], RequestError>>;
  listDueTrips(): Promise<Result<DueTripRow[], RequestError>>;
}

async function list<Row extends object>(
  name: string,
  sql: string,
  params: unknown[],
): Promise<Result<Row[], RequestError>> {
  try {
    const { rows } = await db.query<Row>(sql, params);
    return ok(rows);
  } catch (error) {
    logger.error(`${name} failed`, { error: describeError(error) });
    return err(ERRORS.DATABASE_ERROR);
  }
}

class UnannouncedRepositoryImpl implements IUnannouncedRepository {
  listWarnings(): Promise<Result<UnannouncedWarningRow[], RequestError>> {
    return list(
      'listWarnings',
      `SELECT a.id, a.headline, a.authority, a.severity::text AS severity, a.expires_at,
              COALESCE(
                (SELECT json_agg(${DISTRICT} ORDER BY ar.name_en)
                   FROM ${ALERT_AREAS_TABLE} aa
                   JOIN ${AREAS_TABLE} ar ON ar.id = aa.area_id
                  WHERE aa.alert_id = a.id AND ar.type = 'district'),
                '[]'::json
              ) AS districts
         FROM ${ALERTS_TABLE} a
         JOIN ${SOURCES_TABLE} s ON s.id = a.source_id
        WHERE s.may_redistribute = TRUE
          AND a.status = 'active'
          AND (a.expires_at IS NULL OR a.expires_at > ${NOW})
          AND a.issued_at > ${NOW} - ($1 * INTERVAL '1 hour')
          AND NOT EXISTS (
            SELECT 1 FROM ${NOTIFICATIONS_TABLE} n WHERE n.dedupe_key = 'warning:' || a.id
          )
        ORDER BY a.issued_at
        LIMIT $2`,
      [NOTIFY.WARNING_WINDOW_HOURS, NOTIFY.MAX_WARNINGS_PER_PASS],
    );
  }

  listEarthquakes(): Promise<Result<UnannouncedEarthquakeRow[], RequestError>> {
    return list(
      'listEarthquakes',
      `SELECT e.id, e.magnitude, e.depth_km, e.place, e.occurred_at
         FROM ${SEISMIC_EVENTS_TABLE} e
         JOIN ${SOURCES_TABLE} s ON s.id = e.source_id
        WHERE s.may_redistribute = TRUE
          AND e.magnitude >= $1
          AND e.occurred_at > ${NOW} - ($2 * INTERVAL '1 hour')
          AND NOT EXISTS (
            SELECT 1 FROM ${NOTIFICATIONS_TABLE} n WHERE n.dedupe_key = 'earthquake:' || e.id
          )
        ORDER BY e.occurred_at`,
      [NOTIFY.EARTHQUAKE_MIN_MAGNITUDE, NOTIFY.EARTHQUAKE_WINDOW_HOURS],
    );
  }

  /**
   * One notice covers every new closure in a district, so "new" is measured from that
   * district's last notice. PWD's closures are read and announced by the same lane, one after
   * the other, so a closure is never first seen while a notice is being written.
   */
  listHighwayClosures(): Promise<Result<UnannouncedClosureRow[], RequestError>> {
    return list(
      'listHighwayClosures',
      `SELECT c.id, c.road_name, c.km_markers, c.closed_at, ${DISTRICT} AS district
         FROM ${ROAD_CLOSURES_TABLE} c
         JOIN ${SOURCES_TABLE} s ON s.id = c.source_id
         JOIN ${AREAS_TABLE} ar ON ar.id = c.area_id
        WHERE s.may_redistribute = TRUE
          AND c.status IN ('closed', 'partially_closed')
          AND c.road_type = ANY($1::varchar[])
          AND c.first_seen_at > ${NOW} - ($2 * INTERVAL '1 hour')
          AND c.closed_at > ${NOW} - ($3 * INTERVAL '1 hour')
          AND NOT EXISTS (
            SELECT 1 FROM ${NOTIFICATIONS_TABLE} n
             WHERE n.topic = 'roads'
               AND n.area_ids @> ARRAY[c.area_id]
               AND n.created_at >= c.first_seen_at
          )
        ORDER BY ar.id, c.closed_at DESC`,
      [NOTIFY.ROAD_TYPES, NOTIFY.ROAD_WINDOW_HOURS, NOTIFY.ROAD_MAX_AGE_HOURS],
    );
  }

  /** At most one notice per district per cooldown (WLD-4), never low confidence (WLD-3). */
  listFireDistricts(): Promise<Result<UnannouncedFireRow[], RequestError>> {
    return list(
      'listFireDistricts',
      `SELECT MAX(f.id) AS latest_id, COUNT(*) AS detections, ${DISTRICT} AS district
         FROM ${FIRE_DETECTIONS_TABLE} f
         JOIN ${SOURCES_TABLE} s ON s.id = f.source_id
         JOIN ${AREAS_TABLE} ar ON ar.id = f.area_id
        WHERE s.may_redistribute = TRUE
          AND f.confidence = ANY($1::varchar[])
          AND f.acquired_at > ${NOW} - ($2 * INTERVAL '1 hour')
          AND NOT EXISTS (
            SELECT 1 FROM ${NOTIFICATIONS_TABLE} n
             WHERE n.topic = 'fires'
               AND n.area_ids @> ARRAY[f.area_id]
               AND n.created_at > ${NOW} - ($3 * INTERVAL '1 hour')
          )
        GROUP BY ar.id, ar.slug, ar.name_en, ar.name_hi
        ORDER BY detections DESC`,
      [FIRE_PUSH.CONFIDENCE, FIRE_PUSH.WINDOW_HOURS, FIRE_PUSH.COOLDOWN_HOURS],
    );
  }

  listDueTrips(): Promise<Result<DueTripRow[], RequestError>> {
    return list(
      'listDueTrips',
      `SELECT t.destination, t.departs_at, ${DISTRICT} AS district
         FROM ${DEVICE_TRIPS_TABLE} t
         JOIN ${AREAS_TABLE} ar ON ar.id = t.area_id
        WHERE t.departs_at > ${NOW}
          AND t.departs_at <= ${NOW} + ($1 * INTERVAL '1 minute')
          AND NOT EXISTS (
            SELECT 1 FROM ${NOTIFICATIONS_TABLE} n
             WHERE n.topic = 'trips'
               AND n.trip_destination = t.destination
               AND n.trip_departs_at = t.departs_at
               AND n.area_ids @> ARRAY[t.area_id]
          )
        GROUP BY t.destination, t.departs_at, ar.id, ar.slug, ar.name_en, ar.name_hi
        ORDER BY t.departs_at
        LIMIT $2`,
      [NOTIFY.TRIP_LEAD_MINUTES, NOTIFY.MAX_TRIPS_PER_PASS],
    );
  }
}

export const UnannouncedRepository: IUnannouncedRepository = new UnannouncedRepositoryImpl();
