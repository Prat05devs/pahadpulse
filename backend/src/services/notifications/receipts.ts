import { err, ok, type Result } from 'neverthrow';

import { PUSH } from '../../config/constants.js';
import { DeviceRepository } from '../../repositories/device.repository.js';
import { NotificationRepository } from '../../repositories/notification.repository.js';
import type { RequestError } from '../../utils/errors.js';
import createLogger from '../../utils/logger.js';
import { fetchReceipts } from './expo-push.js';

const logger = createLogger('@notifications.receipts');

export interface ReceiptReport {
  resolved: number;
  tokensDisabled: number;
}

/**
 * A ticket says Expo took the message; the receipt says whether Google or Apple did. Reads
 * every ticket old enough to have one, retires phones that no longer have the app, and leaves
 * tickets with no receipt yet for the next pass.
 */
export async function reconcilePushReceipts(): Promise<Result<ReceiptReport, RequestError>> {
  const expired = await NotificationRepository.closeExpired();
  if (expired.isErr()) return err(expired.error);
  if (expired.value.length > 0) {
    logger.error('notifications went out of date before everyone was told', {
      keys: expired.value,
    });
  }

  const pruned = await DeviceRepository.prunePushTickets(PUSH.RECEIPT_RETENTION_HOURS);
  if (pruned.isErr()) return err(pruned.error);

  const report: ReceiptReport = { resolved: 0, tokensDisabled: 0 };
  let after = '';
  for (let batch = 0; batch < PUSH.MAX_RECEIPT_BATCHES; batch += 1) {
    const tickets = await DeviceRepository.listPendingPushTickets(
      PUSH.RECEIPT_DELAY_MINUTES,
      after,
      PUSH.RECEIPT_BATCH_SIZE,
    );
    if (tickets.isErr()) return err(tickets.error);
    const last = tickets.value.at(-1);
    if (last === undefined) break;
    after = last.ticket_id;

    const receipts = await fetchReceipts(tickets.value.map((ticket) => ticket.ticket_id));
    if (receipts === null) break;

    const unregistered = new Set(receipts.unregistered);
    const disabled = await DeviceRepository.disableTokens(
      tickets.value
        .filter((ticket) => unregistered.has(ticket.ticket_id))
        .map((ticket) => ticket.device_token),
    );
    if (disabled.isErr()) return err(disabled.error);
    const removed = await DeviceRepository.deletePushTickets(receipts.resolved);
    if (removed.isErr()) return err(removed.error);

    report.resolved += removed.value;
    report.tokensDisabled += disabled.value;
    if (tickets.value.length < PUSH.RECEIPT_BATCH_SIZE) break;
  }

  if (report.resolved > 0) logger.info('push receipts reconciled', report);
  return ok(report);
}
