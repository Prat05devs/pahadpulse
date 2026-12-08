import { setTimeout as delay } from 'node:timers/promises';

import { err, ok, type Result } from 'neverthrow';

import { PUSH } from '../../config/constants.js';
import type { ClaimedNotificationRow, RecipientRow } from '../../models/notification.model.js';
import { DeviceRepository } from '../../repositories/device.repository.js';
import { NotificationRepository } from '../../repositories/notification.repository.js';
import { toIsoUtc } from '../../utils/datetime.js';
import { describeError } from '../../utils/describe-error.js';
import type { RequestError } from '../../utils/errors.js';
import createLogger from '../../utils/logger.js';
import { sendMessages, type PushMessage, type SendOutcome } from './expo-push.js';

const logger = createLogger('@notifications.deliver');

/**
 * Sending the queue.
 *
 * One page of devices at a time, always for the most urgent notification waiting, so a severe
 * warning overtakes a road notice already going out to a lakh of phones. Progress is stored
 * after each page: a restart continues from the last device told. If the process dies in the
 * middle of a page, that page is sent again and the phone replaces the first copy (`tag`).
 */

const PAGE_SIZE = PUSH.BATCH_SIZE * PUSH.PARALLEL_BATCHES;

type Sent = Extract<SendOutcome, { kind: 'sent' }>;

export function toPushMessage(
  notification: ClaimedNotificationRow,
  device: RecipientRow,
): PushMessage {
  const hindi = device.language === 'hi';
  const expiresAt = toIsoUtc(notification.expires_at) ?? notification.expires_at;
  return {
    to: device.token,
    title: hindi ? notification.title_hi : notification.title_en,
    body: hindi ? notification.body_hi : notification.body_en,
    data: notification.data,
    sound: 'default',
    // `normal` can wait until a sleeping Android phone next wakes, which is fine for a fire
    // seen from orbit hours ago and for nothing else here.
    priority: notification.topic === 'fires' ? 'normal' : 'high',
    channelId: device.is_legacy ? 'alerts' : notification.channel,
    expiration: Math.floor(new Date(expiresAt).getTime() / 1000),
    // Not `collapseId` on Android: FCM keeps only four collapse keys for a phone that is off.
    ...(device.platform === 'ios'
      ? { collapseId: notification.dedupe_key }
      : { tag: notification.dedupe_key }),
  };
}

/** Sends one batch, retrying briefly. Null when it still has not been delivered. */
async function deliverBatch(
  notification: ClaimedNotificationRow,
  devices: readonly RecipientRow[],
): Promise<Sent | null> {
  const removed = new Set<string>();
  for (const waitMs of [0, ...PUSH.BATCH_RETRY_MS]) {
    if (waitMs > 0) await delay(waitMs);
    let messages = devices
      .filter((device) => !removed.has(device.token))
      .map((device) => toPushMessage(notification, device));
    let outcome = await sendMessages(messages);

    if (outcome.kind === 'foreign-tokens') {
      outcome.tokens.forEach((token) => removed.add(token));
      messages = messages.filter((message) => !removed.has(message.to));
      outcome = await sendMessages(messages);
    }
    if (outcome.kind === 'sent') {
      return { ...outcome, deadTokens: [...outcome.deadTokens, ...removed] };
    }
    if (outcome.kind === 'refused') {
      // Skipped, or one bad batch would hold back every device after it.
      return { kind: 'sent', tickets: [], deadTokens: [...removed] };
    }
  }
  return null;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function backoffSeconds(failedAttempts: number): number {
  return Math.min(PUSH.BACKOFF_SECONDS.FIRST * 2 ** failedAttempts, PUSH.BACKOFF_SECONDS.MAX);
}

/** Sends one page of the most urgent notification. False when nothing is waiting. */
export async function deliverNextPage(): Promise<Result<boolean, RequestError>> {
  const claim = await NotificationRepository.claimNext(PUSH.LEASE_SECONDS);
  if (claim.isErr()) return err(claim.error);
  const notification = claim.value;
  if (notification === null) return ok(false);

  const recipients = await NotificationRepository.listRecipients(
    notification.id,
    notification.last_device_id,
    PAGE_SIZE,
  );
  if (recipients.isErr()) return err(recipients.error);

  const startedAt = Date.now();
  const batches = chunk(recipients.value, PUSH.BATCH_SIZE);
  const outcomes = await Promise.all(batches.map((batch) => deliverBatch(notification, batch)));
  const delivered = outcomes.filter((outcome) => outcome !== null);
  const accepted = delivered.reduce((total, outcome) => total + outcome.tickets.length, 0);

  // Progress is one device id, so it stops before the first batch that failed.
  const firstFailure = outcomes.indexOf(null);
  const isFailure = firstFailure !== -1;
  const told = isFailure ? batches.slice(0, firstFailure) : batches;
  const finished = !isFailure && recipients.value.length < PAGE_SIZE;

  const saved = await NotificationRepository.saveProgress(notification.id, {
    lastDeviceId: told.at(-1)?.at(-1)?.id ?? notification.last_device_id,
    accepted,
    finished,
    retryInSeconds: isFailure ? backoffSeconds(notification.failed_attempts) : null,
  });

  // Housekeeping after the progress, and never a reason to send the page again: a lost ticket
  // costs one delivery receipt, a lost dead token one wasted message. Both log their failures.
  await DeviceRepository.savePushTickets(delivered.flatMap((outcome) => outcome.tickets));
  await DeviceRepository.disableTokens(delivered.flatMap((outcome) => outcome.deadTokens));
  if (saved.isErr()) return err(saved.error);

  if (finished) {
    logger.info('notification sent', {
      key: notification.dedupe_key,
      accepted: notification.accepted + accepted,
    });
  }

  const minimumMs = (recipients.value.length / PUSH.MAX_PER_SECOND) * 1000;
  const spareMs = minimumMs - (Date.now() - startedAt);
  if (spareMs > 0) await delay(spareMs);
  return ok(true);
}

export interface DeliveryWorker {
  /** Stops after the page in flight, whose progress is then stored. */
  stop(): Promise<void>;
}

/** Runs beside the scheduler, on the one instance that has it enabled. */
export function startDeliveryWorker(): DeliveryWorker {
  const stopping = new AbortController();

  const run = async (): Promise<void> => {
    while (!stopping.signal.aborted) {
      const sent = await deliverNextPage().catch((error: unknown) => {
        // Repositories return errors as values, but this loop must outlive anything.
        logger.error('delivery threw', { error: describeError(error) });
        return ok(false);
      });
      if (sent.isOk() && sent.value) continue;
      await delay(PUSH.POLL_MS, undefined, { signal: stopping.signal, ref: false }).catch(
        () => undefined,
      );
    }
  };

  const running = run();
  logger.info('delivery worker started');
  return {
    stop: async () => {
      stopping.abort();
      await running;
      logger.info('delivery worker stopped');
    },
  };
}
