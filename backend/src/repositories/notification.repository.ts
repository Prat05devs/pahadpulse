import { err, ok, type Result } from 'neverthrow';

import { NOTIFY } from '../config/constants.js';
import { db } from '../database/db.js';
import { DEVICE_TOKENS_TABLE, DEVICE_TRIPS_TABLE } from '../models/device.model.js';
import {
  NOTIFICATIONS_TABLE,
  type ClaimedNotificationRow,
  type NewNotification,
  type RecipientRow,
} from '../models/notification.model.js';
import { describeError } from '../utils/describe-error.js';
import { ERRORS, type RequestError } from '../utils/errors.js';
import createLogger from '../utils/logger.js';

const logger = createLogger('@notification.repository');

const NOW = `(now() AT TIME ZONE 'utc')`;

export interface DeliveryProgress {
  /** Every device up to this id has been told or skipped. */
  lastDeviceId: number;
  accepted: number;
  finished: boolean;
  /** Set when the push service failed: how long to leave it before trying again. */
  retryInSeconds: number | null;
}

export interface INotificationRepository {
  /** False when this was already queued: the dedupe key makes announcing idempotent. */
  enqueue(notification: NewNotification): Promise<Result<boolean, RequestError>>;
  /** Takes the most urgent waiting notification for `leaseSeconds`, or null. */
  claimNext(leaseSeconds: number): Promise<Result<ClaimedNotificationRow | null, RequestError>>;
  /** The next devices to tell, in id order, after `afterDeviceId`. */
  listRecipients(
    notificationId: number,
    afterDeviceId: number,
    limit: number,
  ): Promise<Result<RecipientRow[], RequestError>>;
  saveProgress(id: number, progress: DeliveryProgress): Promise<Result<void, RequestError>>;
  /** Closes notifications that went out of date before everyone was told. Their keys. */
  closeExpired(): Promise<Result<string[], RequestError>>;
  /** When the longest-waiting unfinished notification was queued, or null. */
  oldestWaitingSince(): Promise<Result<string | null, RequestError>>;
  prune(retentionDays: number): Promise<Result<number, RequestError>>;
}

/**
 * A device covers an area when it follows all of Uttarakhand, follows that district, or has a
 * saved trip there around now. An empty `area_ids` on the notification is the whole state.
 */
const COVERS_AREA = `(
  d.area_ids IS NULL
  OR n.area_ids = '{}'
  OR d.area_ids && n.area_ids
  OR EXISTS (
    SELECT 1 FROM ${DEVICE_TRIPS_TABLE} t
     WHERE t.device_id = d.id
       AND t.area_id = ANY(n.area_ids)
       AND t.departs_at BETWEEN ${NOW} - INTERVAL '${NOTIFY.TRIP_AFTER_HOURS} hours'
                            AND ${NOW} + INTERVAL '${NOTIFY.TRIP_BEFORE_HOURS} hours'
  )
)`;

/** What an app older than notification choices receives: what it always did. */
const CHOSEN_TOPICS = `COALESCE(d.topics, ARRAY['warnings', 'fires']::varchar[])`;

class NotificationRepositoryImpl implements INotificationRepository {
  async enqueue(notification: NewNotification): Promise<Result<boolean, RequestError>> {
    try {
      const { rowCount } = await db.query(
        `INSERT INTO ${NOTIFICATIONS_TABLE}
           (dedupe_key, topic, reach, area_ids, trip_destination, trip_departs_at, rank, channel,
            title_en, title_hi, body_en, body_hi, data, expires_at)
         VALUES ($1, $2, $3, $4::int[], $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (dedupe_key) DO NOTHING`,
        [
          notification.dedupeKey,
          notification.topic,
          notification.reach,
          notification.areaIds,
          notification.trip?.destination ?? null,
          notification.trip?.departsAt ?? null,
          notification.rank,
          notification.channel,
          notification.title.en,
          notification.title.hi,
          notification.body.en,
          notification.body.hi,
          JSON.stringify(notification.data),
          notification.expiresAt,
        ],
      );
      return ok((rowCount ?? 0) > 0);
    } catch (error) {
      logger.error('enqueue failed', {
        dedupeKey: notification.dedupeKey,
        error: describeError(error),
      });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async claimNext(
    leaseSeconds: number,
  ): Promise<Result<ClaimedNotificationRow | null, RequestError>> {
    try {
      // SKIP LOCKED and the lease together keep two processes off the same notification while
      // a deploy overlaps. If the holder dies, the lease runs out and the next one continues.
      const { rows } = await db.query<ClaimedNotificationRow>(
        `UPDATE ${NOTIFICATIONS_TABLE}
            SET available_at = ${NOW} + ($1 * INTERVAL '1 second')
          WHERE id = (
            SELECT id FROM ${NOTIFICATIONS_TABLE}
             WHERE finished_at IS NULL
               AND available_at <= ${NOW}
               AND expires_at > ${NOW}
             ORDER BY rank, id
             LIMIT 1
               FOR UPDATE SKIP LOCKED
          )
        RETURNING id, dedupe_key, topic, channel, title_en, title_hi, body_en, body_hi, data,
                  expires_at, last_device_id, accepted, failed_attempts`,
        [leaseSeconds],
      );
      return ok(rows[0] ?? null);
    } catch (error) {
      logger.error('claimNext failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async listRecipients(
    notificationId: number,
    afterDeviceId: number,
    limit: number,
  ): Promise<Result<RecipientRow[], RequestError>> {
    try {
      // The position is a parameter, not a join to `n.last_device_id`: only then does each
      // page start from it in the index instead of reading every device before it.
      const { rows } = await db.query<RecipientRow>(
        `SELECT d.id, d.token, d.platform, d.language, d.topics IS NULL AS is_legacy
           FROM ${NOTIFICATIONS_TABLE} n
           JOIN ${DEVICE_TOKENS_TABLE} d ON d.id > $2
          WHERE n.id = $1
            AND d.disabled_at IS NULL
            AND CASE n.reach
                  WHEN 'everyone' THEN TRUE
                  WHEN 'area'     THEN ${COVERS_AREA}
                  WHEN 'topic'    THEN n.topic = ANY(${CHOSEN_TOPICS}) AND ${COVERS_AREA}
                  WHEN 'trip'     THEN EXISTS (
                    SELECT 1 FROM ${DEVICE_TRIPS_TABLE} t
                     WHERE t.device_id = d.id
                       AND t.destination = n.trip_destination
                       AND t.departs_at = n.trip_departs_at
                       AND t.area_id = ANY(n.area_ids)
                  )
                END
          ORDER BY d.id
          LIMIT $3`,
        [notificationId, afterDeviceId, limit],
      );
      return ok(rows);
    } catch (error) {
      logger.error('listRecipients failed', { notificationId, error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async saveProgress(id: number, progress: DeliveryProgress): Promise<Result<void, RequestError>> {
    try {
      await db.query(
        `UPDATE ${NOTIFICATIONS_TABLE}
            SET last_device_id  = $2,
                accepted        = accepted + $3,
                finished_at     = CASE WHEN $4::boolean THEN ${NOW} END,
                failed_attempts = CASE WHEN $5::int IS NULL THEN 0 ELSE failed_attempts + 1 END,
                available_at    = ${NOW} + (COALESCE($5::int, 0) * INTERVAL '1 second')
          WHERE id = $1`,
        [id, progress.lastDeviceId, progress.accepted, progress.finished, progress.retryInSeconds],
      );
      return ok(undefined);
    } catch (error) {
      logger.error('saveProgress failed', { id, error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async closeExpired(): Promise<Result<string[], RequestError>> {
    try {
      const { rows } = await db.query<{ dedupe_key: string }>(
        `UPDATE ${NOTIFICATIONS_TABLE}
            SET finished_at = ${NOW}
          WHERE finished_at IS NULL AND expires_at <= ${NOW}
        RETURNING dedupe_key`,
      );
      return ok(rows.map((row) => row.dedupe_key));
    } catch (error) {
      logger.error('closeExpired failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async oldestWaitingSince(): Promise<Result<string | null, RequestError>> {
    try {
      const { rows } = await db.query<{ since: string | null }>(
        `SELECT MIN(created_at) AS since
           FROM ${NOTIFICATIONS_TABLE}
          WHERE finished_at IS NULL`,
      );
      return ok(rows[0]?.since ?? null);
    } catch (error) {
      logger.error('oldestWaitingSince failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }

  async prune(retentionDays: number): Promise<Result<number, RequestError>> {
    try {
      const { rowCount } = await db.query(
        `DELETE FROM ${NOTIFICATIONS_TABLE}
          WHERE finished_at IS NOT NULL
            AND created_at <= ${NOW} - ($1 * INTERVAL '1 day')`,
        [retentionDays],
      );
      return ok(rowCount ?? 0);
    } catch (error) {
      logger.error('prune failed', { error: describeError(error) });
      return err(ERRORS.DATABASE_ERROR);
    }
  }
}

export const NotificationRepository: INotificationRepository = new NotificationRepositoryImpl();
