import { err, ok, type Result } from 'neverthrow';

import { db } from '../database/db.js';
import { AREAS_TABLE } from '../models/area.model.js';
import {
  DEVICE_TOKENS_TABLE,
  DEVICE_TRIPS_TABLE,
  PUSH_NOTIFICATION_TICKETS_TABLE,
  type DeviceLanguage,
  type DevicePlatform,
  type PushNotificationTicketRow,
} from '../models/device.model.js';
import type { SelectableTopic } from '../types/notification.js';
import { describeError } from '../utils/describe-error.js';
import { ERRORS, type RequestError } from '../utils/errors.js';
import createLogger from '../utils/logger.js';

const logger = createLogger('@device.repository');

export interface DeviceTripInput {
  destination: string;
  district: string;
  /** UTC `YYYY-MM-DD HH:MM:SS`. */
  departsAt: string;
}

/** Everything the server knows about a device. Each registration replaces all of it. */
export interface RegisterDeviceInput {
  token: string;
  platform: DevicePlatform;
  language: DeviceLanguage;
  /** Null from an app older than notification choices (migration 073). */
  topics: readonly SelectableTopic[] | null;
  /** District slugs. Null means all of Uttarakhand. */
  districts: readonly string[] | null;
  trips: readonly DeviceTripInput[];
}

export interface PushTicketInput {
  ticketId: string;
  token: string;
}

export interface IDeviceRepository {
  register(input: RegisterDeviceInput): Promise<Result<void, RequestError>>;
  unregister(token: string): Promise<Result<void, RequestError>>;
  disableTokens(tokens: readonly string[]): Promise<Result<number, RequestError>>;
  pruneTrips(departedHoursAgo: number): Promise<Result<number, RequestError>>;
  savePushTickets(tickets: readonly PushTicketInput[]): Promise<Result<number, RequestError>>;
  /** Tickets old enough to have a receipt, in id order after `afterTicketId`. */
  listPendingPushTickets(
    minimumAgeMinutes: number,
    afterTicketId: string,
    limit: number,
  ): Promise<Result<PushNotificationTicketRow[], RequestError>>;
  deletePushTickets(ticketIds: readonly string[]): Promise<Result<number, RequestError>>;
  prunePushTickets(retentionHours: number): Promise<Result<number, RequestError>>;
}

class DeviceRepositoryImpl implements IDeviceRepository {
  /**
   * Registering the same token twice is the normal case, not an error: the app registers again
   * when a choice changes and at least once a day, because a push token can rotate without the
   * reader doing anything. The upsert also clears `disabled_at`, which is what makes a
   * reinstall start working again.
   *
   * One statement, so a device is never left with new choices and old trips. A district slug
   * that matches nothing is ignored; if none match, `array_agg` gives NULL, which is the whole
   * state. Too many warnings is the safer mistake than none.
   */
  async register(input: RegisterDeviceInput): Promise<Result<void, RequestError>> {
    try {
      await db.query(
        `WITH device AS (
           INSERT INTO ${DEVICE_TOKENS_TABLE} (token, platform, language, topics, area_ids)
           VALUES ($1, $2, $3, $4::varchar[],
                   (SELECT array_agg(id) FROM ${AREAS_TABLE}
                     WHERE type = 'district' AND slug = ANY($5::varchar[])))
           ON CONFLICT (token) DO UPDATE SET
             platform    = EXCLUDED.platform,
             language    = EXCLUDED.language,
             topics      = EXCLUDED.topics,
             area_ids    = EXCLUDED.area_ids,
             disabled_at = NULL,
             updated_at  = (now() AT TIME ZONE 'utc')
           RETURNING id
         ),
         wanted AS (
           SELECT device.id AS device_id, v.destination, a.id AS area_id, v.departs_at
             FROM device
            CROSS JOIN unnest($6::varchar[], $7::varchar[], $8::timestamp[])
                    AS v(destination, district, departs_at)
             JOIN ${AREAS_TABLE} a ON a.type = 'district' AND a.slug = v.district
         ),
         removed AS (
           DELETE FROM ${DEVICE_TRIPS_TABLE} t
            USING device
            WHERE t.device_id = device.id
              AND NOT EXISTS (
                SELECT 1 FROM wanted w
                 WHERE w.destination = t.destination AND w.departs_at = t.departs_at
              )
         )
         INSERT INTO ${DEVICE_TRIPS_TABLE} (device_id, destination, area_id, departs_at)
         SELECT device_id, destination, area_id, departs_at FROM wanted
         ON CONFLICT DO NOTHING`,
        [
          input.token,
          input.platform,
          input.language,
          input.topics,
          input.districts,
          input.trips.map((trip) => trip.destination),
          input.trips.map((trip) => trip.district),
          input.trips.map((trip) => trip.departsAt),
        ],
      );
      return ok(undefined);
    } catch (error) {
      logger.error('register failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  /** Turning notifications off must take effect even if the row was never there. */
  async unregister(token: string): Promise<Result<void, RequestError>> {
    try {
      await db.query(`DELETE FROM ${DEVICE_TOKENS_TABLE} WHERE token = $1`, [token]);
      return ok(undefined);
    } catch (error) {
      logger.error('unregister failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  /** Expo said these tokens no longer exist. Recorded, not deleted (migration 054). */
  async disableTokens(tokens: readonly string[]): Promise<Result<number, RequestError>> {
    if (tokens.length === 0) return ok(0);
    try {
      const { rowCount } = await db.query(
        `UPDATE ${DEVICE_TOKENS_TABLE}
            SET disabled_at = (now() AT TIME ZONE 'utc'),
                updated_at  = (now() AT TIME ZONE 'utc')
          WHERE token = ANY($1::varchar[]) AND disabled_at IS NULL`,
        [[...tokens]],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('disableTokens failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async pruneTrips(departedHoursAgo: number): Promise<Result<number, RequestError>> {
    try {
      const { rowCount } = await db.query(
        `DELETE FROM ${DEVICE_TRIPS_TABLE}
          WHERE departs_at <= (now() AT TIME ZONE 'utc') - ($1 * INTERVAL '1 hour')`,
        [departedHoursAgo],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('pruneTrips failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  /**
   * Persists successful send tickets so the provider handoff can be verified later. Joined to
   * the devices because one that unregistered while its message was in flight would otherwise
   * fail the whole batch on the foreign key.
   */
  async savePushTickets(
    tickets: readonly PushTicketInput[],
  ): Promise<Result<number, RequestError>> {
    if (tickets.length === 0) return ok(0);
    try {
      const { rowCount } = await db.query(
        `INSERT INTO ${PUSH_NOTIFICATION_TICKETS_TABLE} (ticket_id, device_token)
         SELECT v.ticket_id, d.token
           FROM unnest($1::varchar[], $2::varchar[]) AS v(ticket_id, token)
           JOIN ${DEVICE_TOKENS_TABLE} d ON d.token = v.token
         ON CONFLICT (ticket_id) DO NOTHING`,
        [tickets.map((ticket) => ticket.ticketId), tickets.map((ticket) => ticket.token)],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('savePushTickets failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async listPendingPushTickets(
    minimumAgeMinutes: number,
    afterTicketId: string,
    limit: number,
  ): Promise<Result<PushNotificationTicketRow[], RequestError>> {
    try {
      const { rows } = await db.query<PushNotificationTicketRow>(
        `SELECT ticket_id, device_token
           FROM ${PUSH_NOTIFICATION_TICKETS_TABLE}
          WHERE ticket_id > $2
            AND created_at <= (now() AT TIME ZONE 'utc') - ($1 * INTERVAL '1 minute')
          ORDER BY ticket_id
          LIMIT $3`,
        [minimumAgeMinutes, afterTicketId, limit],
      );
      return ok(rows);
    } catch (error) {
      logger.error('listPendingPushTickets failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async deletePushTickets(ticketIds: readonly string[]): Promise<Result<number, RequestError>> {
    if (ticketIds.length === 0) return ok(0);
    try {
      const { rowCount } = await db.query(
        `DELETE FROM ${PUSH_NOTIFICATION_TICKETS_TABLE} WHERE ticket_id = ANY($1::varchar[])`,
        [[...ticketIds]],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('deletePushTickets failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  /** Expo clears receipts after 24 hours; retaining older IDs only grows dead state. */
  async prunePushTickets(retentionHours: number): Promise<Result<number, RequestError>> {
    try {
      const { rowCount } = await db.query(
        `DELETE FROM ${PUSH_NOTIFICATION_TICKETS_TABLE}
          WHERE created_at <= (now() AT TIME ZONE 'utc') - ($1 * INTERVAL '1 hour')`,
        [retentionHours],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('prunePushTickets failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }
}

export const DeviceRepository: IDeviceRepository = new DeviceRepositoryImpl();
