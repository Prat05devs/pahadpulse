import { z } from 'zod';

import { PUSH } from '../../config/constants.js';
import { env } from '../../config/env.js';
import type { NotificationChannel } from '../../types/notification.js';
import { describeError } from '../../utils/describe-error.js';
import createLogger from '../../utils/logger.js';

const logger = createLogger('@notifications.expo');

/** Expo's push API, and nothing else: one request in, one typed outcome out. */

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string | number>;
  sound: 'default';
  priority: 'high' | 'normal';
  channelId: NotificationChannel;
  /** Unix seconds. The phone never shows it after this, however long it was off. */
  expiration: number;
  /** A repeat with the same tag (Android) or collapse id (iOS) replaces the first. */
  tag?: string;
  collapseId?: string;
}

export type SendOutcome =
  | { kind: 'sent'; tickets: { ticketId: string; token: string }[]; deadTokens: string[] }
  /** Not delivered, and worth another try. */
  | { kind: 'failed' }
  /** Some tokens belong to another app. Expo refuses the whole batch until they are gone. */
  | { kind: 'foreign-tokens'; tokens: string[] }
  /** Expo will never accept this batch. */
  | { kind: 'refused' };

const ErrorDetailsSchema = z.object({ error: z.string().optional() }).loose().optional();

const TicketSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), id: z.string().min(1) }).loose(),
  z.object({ status: z.literal('error'), details: ErrorDetailsSchema }).loose(),
]);

/** Exactly one ticket per message, in the same order. */
const TicketsSchema = z.object({ data: z.array(TicketSchema) }).loose();

const ReceiptSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok') }).loose(),
  z.object({ status: z.literal('error'), details: ErrorDetailsSchema }).loose(),
]);
const ReceiptsSchema = z.object({ data: z.record(z.string(), ReceiptSchema) }).loose();

const ForeignTokensSchema = z.object({
  errors: z.tuple([
    z.object({
      code: z.literal('PUSH_TOO_MANY_EXPERIENCE_IDS'),
      // Each app's name, and which of the tokens are its.
      details: z.record(z.string(), z.array(z.string())),
    }),
  ]),
});

/** Only the codes are logged: the rest of an error can repeat the tokens. */
const ErrorCodesSchema = z.object({ errors: z.array(z.object({ code: z.string() })) });

/** The response and its JSON body, or null when the request itself failed. */
async function post(
  url: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; payload: unknown } | null> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        ...(env.EXPO_ACCESS_TOKEN === undefined
          ? {}
          : { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PUSH.TIMEOUT_MS),
    });
    const payload: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, payload };
  } catch (error) {
    logger.warn('push service unreachable', { error: describeError(error) });
    return null;
  }
}

/** How many of each error, so a lakh of failures is one log line. */
function countEach(errors: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const error of errors) counts[error] = (counts[error] ?? 0) + 1;
  return counts;
}

function readRejection(status: number, payload: unknown): SendOutcome {
  const foreign = ForeignTokensSchema.safeParse(payload);
  if (foreign.success) {
    const { [PUSH.EXPERIENCE]: ours, ...others } = foreign.data.errors[0].details;
    // Without our own name in the list nothing says which tokens to keep.
    if (ours !== undefined) return { kind: 'foreign-tokens', tokens: Object.values(others).flat() };
  }
  const codes = ErrorCodesSchema.safeParse(payload);
  logger.error('push request rejected', {
    status,
    codes: codes.success ? codes.data.errors.map((error) => error.code) : [],
  });
  // A malformed batch fails the same way every time. Anything else (too many requests, a
  // revoked access token, an Expo outage) can pass, and a warning is worth waiting for.
  return { kind: status === 400 ? 'refused' : 'failed' };
}

/** Sends up to `PUSH.BATCH_SIZE` messages. */
export async function sendMessages(messages: readonly PushMessage[]): Promise<SendOutcome> {
  if (messages.length === 0) return { kind: 'sent', tickets: [], deadTokens: [] };
  const response = await post(PUSH.EXPO_URL, messages);
  if (response === null) return { kind: 'failed' };
  if (!response.ok) return readRejection(response.status, response.payload);

  const parsed = TicketsSchema.safeParse(response.payload);
  if (!parsed.success || parsed.data.data.length !== messages.length) {
    logger.warn('push response did not match the request', { messages: messages.length });
    return { kind: 'failed' };
  }

  const tickets: { ticketId: string; token: string }[] = [];
  const deadTokens: string[] = [];
  const errors: string[] = [];
  parsed.data.data.forEach((ticket, index) => {
    const token = messages[index]?.to;
    if (token === undefined) return;
    if (ticket.status === 'ok') tickets.push({ ticketId: ticket.id, token });
    else if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(token);
    else errors.push(ticket.details?.error ?? 'unknown');
  });
  if (errors.length > 0) logger.warn('push tickets failed', { errors: countEach(errors) });
  return { kind: 'sent', tickets, deadTokens };
}

export interface ReceiptOutcome {
  /** Tickets Expo has an answer for. The rest are still on their way. */
  resolved: string[];
  /** Tickets whose phone no longer has the app. */
  unregistered: string[];
}

/** Null when the receipts could not be read; the tickets are then kept for the next pass. */
export async function fetchReceipts(ticketIds: readonly string[]): Promise<ReceiptOutcome | null> {
  const response = await post(PUSH.EXPO_RECEIPTS_URL, { ids: ticketIds });
  if (response === null) return null;
  const parsed = ReceiptsSchema.safeParse(response.payload);
  if (!response.ok || !parsed.success) {
    logger.warn('push receipts could not be read', { status: response.status });
    return null;
  }

  const outcome: ReceiptOutcome = { resolved: [], unregistered: [] };
  const errors: string[] = [];
  for (const [ticketId, receipt] of Object.entries(parsed.data.data)) {
    outcome.resolved.push(ticketId);
    if (receipt.status === 'ok') continue;
    if (receipt.details?.error === 'DeviceNotRegistered') outcome.unregistered.push(ticketId);
    else errors.push(receipt.details?.error ?? 'unknown');
  }
  // Bad FCM or APNs credentials show up here and nowhere else.
  if (errors.length > 0) logger.error('push receipts failed', { errors: countEach(errors) });
  return outcome;
}
