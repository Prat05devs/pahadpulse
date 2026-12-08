import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ok } from 'neverthrow';

import type { ClaimedNotificationRow, RecipientRow } from '../../models/notification.model.js';
import type { IDeviceRepository } from '../../repositories/device.repository.js';
import type {
  DeliveryProgress,
  INotificationRepository,
} from '../../repositories/notification.repository.js';

const queue = {
  claimNext: jest.fn<INotificationRepository['claimNext']>(),
  listRecipients: jest.fn<INotificationRepository['listRecipients']>(),
  saveProgress: jest.fn<INotificationRepository['saveProgress']>(),
};
const devices = {
  savePushTickets: jest.fn<IDeviceRepository['savePushTickets']>(),
  disableTokens: jest.fn<IDeviceRepository['disableTokens']>(),
};
const sleep = jest.fn<(ms: number) => Promise<void>>();

jest.unstable_mockModule('../../repositories/notification.repository.js', () => ({
  NotificationRepository: queue,
}));
jest.unstable_mockModule('../../repositories/device.repository.js', () => ({
  DeviceRepository: devices,
}));
// Retries and the send rate wait for real seconds otherwise.
jest.unstable_mockModule('node:timers/promises', () => ({ setTimeout: sleep }));

const { deliverNextPage, startDeliveryWorker, toPushMessage } = await import('./deliver.js');

const fetchMock = jest.fn<typeof fetch>();

const notification: ClaimedNotificationRow = {
  id: 1,
  dedupe_key: 'warning:12',
  topic: 'warnings',
  channel: 'warnings',
  title_en: 'Weather warning · Chamoli',
  title_hi: 'मौसम चेतावनी · चमोली',
  body_en: 'Heavy rainfall',
  body_hi: 'भारी वर्षा',
  data: { alertId: 12 },
  expires_at: '2026-12-08 18:00:00',
  last_device_id: 10,
  accepted: 0,
  failed_attempts: 0,
};

function device(id: number, overrides: Partial<RecipientRow> = {}): RecipientRow {
  return {
    id,
    token: `ExponentPushToken[${id}]`,
    platform: 'android',
    language: 'en',
    is_legacy: false,
    ...overrides,
  };
}

function devicesFrom(first: number, count: number): RecipientRow[] {
  return Array.from({ length: count }, (_, index) => device(first + index));
}

type Sent = { to: string }[];

function sentIn(call: Parameters<typeof fetch>): Sent {
  return JSON.parse(String(call[1]?.body)) as Sent;
}

function reply(status: number, payload: unknown): Response {
  return { ok: status < 400, status, json: () => Promise.resolve(payload) } as Response;
}

const accepted = (messages: Sent): Response =>
  reply(200, { data: messages.map(({ to }) => ({ status: 'ok', id: `ticket-${to}` })) });

/** Answers each request from what it was asked to send. */
function expo(answer: (messages: Sent) => Response): void {
  fetchMock.mockImplementation((...call) => Promise.resolve(answer(sentIn(call))));
}

function progress(): DeliveryProgress | undefined {
  return queue.saveProgress.mock.calls.at(-1)?.[1];
}

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = fetchMock;
  sleep.mockResolvedValue(undefined);
  queue.claimNext.mockResolvedValue(ok(notification));
  queue.listRecipients.mockResolvedValue(ok([device(11), device(12)]));
  queue.saveProgress.mockResolvedValue(ok(undefined));
  devices.savePushTickets.mockResolvedValue(ok(0));
  devices.disableTokens.mockResolvedValue(ok(0));
  expo(accepted);
});

describe('toPushMessage', () => {
  it('writes in the reader’s language, on the channel, until the warning expires', () => {
    expect(toPushMessage(notification, device(11, { language: 'hi' }))).toMatchObject({
      title: 'मौसम चेतावनी · चमोली',
      channelId: 'warnings',
      priority: 'high',
      sound: 'default',
      expiration: Date.UTC(2026, 11, 8, 18) / 1000,
      tag: 'warning:12',
    });
  });

  /** An Android phone never shows a message whose channel it does not have. */
  it('uses the only channel an older app has', () => {
    expect(toPushMessage(notification, device(11, { is_legacy: true })).channelId).toBe('alerts');
  });

  it('uses the replacement key each platform understands', () => {
    const ios = toPushMessage(notification, device(11, { platform: 'ios' }));
    expect(ios.collapseId).toBe('warning:12');
    expect(ios.tag).toBeUndefined();
  });
});

describe('deliverNextPage', () => {
  it('is idle when nothing is waiting', async () => {
    queue.claimNext.mockResolvedValue(ok(null));
    expect((await deliverNextPage())._unsafeUnwrap()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the last page and finishes', async () => {
    expect((await deliverNextPage())._unsafeUnwrap()).toBe(true);
    expect(progress()).toEqual({
      lastDeviceId: 12,
      accepted: 2,
      finished: true,
      retryInSeconds: null,
    });
    expect(devices.savePushTickets).toHaveBeenCalledWith([
      { ticketId: 'ticket-ExponentPushToken[11]', token: 'ExponentPushToken[11]' },
      { ticketId: 'ticket-ExponentPushToken[12]', token: 'ExponentPushToken[12]' },
    ]);
  });

  it('finishes when nobody asked for it', async () => {
    queue.listRecipients.mockResolvedValue(ok([]));
    await deliverNextPage();
    expect(progress()).toMatchObject({ lastDeviceId: 10, finished: true });
  });

  it('sends a full page in batches of 100, stays under the rate limit, and is not finished', async () => {
    queue.listRecipients.mockResolvedValue(ok(devicesFrom(11, 600)));
    await deliverNextPage();

    expect(fetchMock.mock.calls.map((call) => sentIn(call).length)).toEqual(Array(6).fill(100));
    expect(progress()).toMatchObject({ lastDeviceId: 610, accepted: 600, finished: false });
    // 600 messages at 500 a second take 1.2 seconds, however fast Expo answered.
    const waited = sleep.mock.calls.at(-1)?.[0] ?? 0;
    expect(waited).toBeGreaterThan(900);
    expect(waited).toBeLessThanOrEqual(1200);
  });

  it('retries a failed batch without repeating the ones that went out', async () => {
    queue.listRecipients.mockResolvedValue(ok(devicesFrom(11, 300)));
    let failures = 1;
    expo((messages) => {
      if (messages[0]?.to === 'ExponentPushToken[111]' && failures-- > 0) return reply(503, {});
      return accepted(messages);
    });
    await deliverNextPage();

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(progress()).toMatchObject({ lastDeviceId: 310, accepted: 300, finished: true });
  });

  it('stops before the batch that kept failing, and waits longer each time', async () => {
    queue.claimNext.mockResolvedValue(ok({ ...notification, failed_attempts: 2 }));
    queue.listRecipients.mockResolvedValue(ok(devicesFrom(11, 300)));
    expo((messages) =>
      messages[0]?.to === 'ExponentPushToken[111]' ? reply(429, {}) : accepted(messages),
    );
    await deliverNextPage();

    expect(progress()).toMatchObject({ lastDeviceId: 110, finished: false, retryInSeconds: 40 });
  });

  it.each([
    ['the push service cannot be reached', () => Promise.reject(new TypeError('fetch failed'))],
    ['the access token is refused', () => Promise.resolve(reply(401, {}))],
    ['the answer is not the one expected', () => Promise.resolve(reply(200, { data: [] }))],
  ])('keeps the warning waiting when %s', async (_case, answer) => {
    fetchMock.mockImplementation(answer);
    await deliverNextPage();
    expect(progress()).toEqual({
      lastDeviceId: 10,
      accepted: 0,
      finished: false,
      retryInSeconds: 10,
    });
  });

  it('retires a phone that no longer has the app', async () => {
    expo((messages) =>
      reply(200, {
        data: messages.map(({ to }) =>
          to === 'ExponentPushToken[11]'
            ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id: 'ticket' },
        ),
      }),
    );
    await deliverNextPage();
    expect(devices.disableTokens).toHaveBeenCalledWith(['ExponentPushToken[11]']);
    expect(progress()).toMatchObject({ accepted: 1, finished: true });
  });

  /** Anyone can register a token from their own Expo app, and one refuses the whole batch. */
  it('drops another app’s token and still tells everyone else', async () => {
    const foreign = 'ExponentPushToken[11]';
    expo((messages) =>
      messages.some(({ to }) => to === foreign)
        ? reply(400, {
            errors: [
              {
                code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
                details: {
                  '@someone/else': [foreign],
                  '@wtsolutions5s-team/wt-it-solutions': ['ExponentPushToken[12]'],
                },
              },
            ],
          })
        : accepted(messages),
    );
    await deliverNextPage();
    expect(devices.disableTokens).toHaveBeenCalledWith([foreign]);
    expect(progress()).toMatchObject({ lastDeviceId: 12, accepted: 1, finished: true });
  });

  it('skips a batch Expo will never accept rather than blocking everyone after it', async () => {
    fetchMock.mockResolvedValue(reply(400, { errors: [{ code: 'VALIDATION_ERROR' }] }));
    await deliverNextPage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(progress()).toMatchObject({ lastDeviceId: 12, accepted: 0, finished: true });
  });
});

describe('startDeliveryWorker', () => {
  it('finishes the page in flight before stopping', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const worker = startDeliveryWorker();
    while (fetchMock.mock.calls.length === 0) await Promise.resolve();

    const stopped = worker.stop();
    expect(queue.saveProgress).not.toHaveBeenCalled();
    answer(accepted([{ to: 'a' }, { to: 'b' }]));
    await stopped;

    expect(progress()).toMatchObject({ accepted: 2, finished: true });
    expect(queue.claimNext).toHaveBeenCalledTimes(1);
  });
});
