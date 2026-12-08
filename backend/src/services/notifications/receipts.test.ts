import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ok } from 'neverthrow';

import type { IDeviceRepository } from '../../repositories/device.repository.js';
import type { INotificationRepository } from '../../repositories/notification.repository.js';

const devices = {
  prunePushTickets: jest.fn<IDeviceRepository['prunePushTickets']>(),
  listPendingPushTickets: jest.fn<IDeviceRepository['listPendingPushTickets']>(),
  disableTokens: jest.fn<IDeviceRepository['disableTokens']>(),
  deletePushTickets: jest.fn<IDeviceRepository['deletePushTickets']>(),
};
const closeExpired = jest.fn<INotificationRepository['closeExpired']>();
jest.unstable_mockModule('../../repositories/device.repository.js', () => ({
  DeviceRepository: devices,
}));
jest.unstable_mockModule('../../repositories/notification.repository.js', () => ({
  NotificationRepository: { closeExpired },
}));

const { reconcilePushReceipts } = await import('./receipts.js');

const fetchMock = jest.fn<typeof fetch>();

function tickets(first: number, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const id = String(first + index).padStart(5, '0');
    return { ticket_id: id, device_token: `token-${id}` };
  });
}

function receipts(data: Record<string, unknown>): void {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ data }),
  } as Response);
}

beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = fetchMock;
  closeExpired.mockResolvedValue(ok([]));
  devices.prunePushTickets.mockResolvedValue(ok(0));
  devices.listPendingPushTickets.mockResolvedValue(ok([]));
  devices.disableTokens.mockImplementation((tokens) => Promise.resolve(ok(tokens.length)));
  devices.deletePushTickets.mockImplementation((ids) => Promise.resolve(ok(ids.length)));
});

describe('reconcilePushReceipts', () => {
  it('retires unregistered phones and keeps tickets that have no receipt yet', async () => {
    devices.listPendingPushTickets.mockResolvedValueOnce(ok(tickets(1, 3)));
    receipts({
      '00001': { status: 'ok' },
      '00002': { status: 'error', details: { error: 'DeviceNotRegistered' } },
    });

    const report = (await reconcilePushReceipts())._unsafeUnwrap();

    expect(devices.disableTokens).toHaveBeenCalledWith(['token-00002']);
    expect(devices.deletePushTickets).toHaveBeenCalledWith(['00001', '00002']);
    expect(report).toEqual({ resolved: 2, tokensDisabled: 1 });
  });

  it('works through every batch, moving past tickets it has already asked about', async () => {
    devices.listPendingPushTickets
      .mockResolvedValueOnce(ok(tickets(1, 1_000)))
      .mockResolvedValueOnce(ok(tickets(1_001, 5)));
    receipts({});
    receipts({});

    await reconcilePushReceipts();

    expect(devices.listPendingPushTickets.mock.calls.map((call) => call[1])).toEqual(['', '01000']);
  });

  it('keeps every ticket when the receipts cannot be read', async () => {
    devices.listPendingPushTickets.mockResolvedValue(ok(tickets(1, 1_000)));
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    await reconcilePushReceipts();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(devices.deletePushTickets).not.toHaveBeenCalled();
  });
});
