import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { err, ok } from 'neverthrow';

import { ERRORS } from '../utils/errors.js';

const mockListAll = jest.fn<() => Promise<unknown>>();
jest.unstable_mockModule('../repositories/source.repository.js', () => ({
  SourceRepository: { listAll: mockListAll },
}));

const mockOldestWaiting = jest.fn<() => Promise<unknown>>();
jest.unstable_mockModule('../repositories/notification.repository.js', () => ({
  NotificationRepository: { oldestWaitingSince: mockOldestWaiting },
}));

const { getFeedHealth, getSafetyHealth } = await import('./source.controller.js');

const NOW = new Date('2026-12-08T15:00:00Z');
const healthy = [
  { key: 'sachet-ndma', lastSuccessAt: '2026-12-08 14:57:00' },
  { key: 'pwd-uk-road-closures', lastSuccessAt: '2026-12-08 14:51:00' },
  { key: 'open-meteo', lastSuccessAt: '2026-12-08 14:10:00' },
];

beforeEach(() => {
  mockListAll.mockReset();
});

describe('getFeedHealth', () => {
  it('is ok while every critical feed has been read recently', async () => {
    mockListAll.mockResolvedValue(ok(healthy));
    expect((await getFeedHealth(NOW))._unsafeUnwrap().status).toBe('ok');
  });

  it.each([
    ['stopped arriving', '2026-12-08 14:30:00'],
    ['never arrived', null],
  ])('is late when official warnings have %s', async (_case, lastSuccessAt) => {
    mockListAll.mockResolvedValue(ok([{ ...healthy[0], lastSuccessAt }, ...healthy.slice(1)]));
    const health = (await getFeedHealth(NOW))._unsafeUnwrap();

    expect(health.status).toBe('late');
    expect(health.feeds.filter((feed) => feed.status === 'late').map((feed) => feed.key)).toEqual([
      'sachet-ndma',
    ]);
  });

  it('does not report healthy when the run log cannot be read', async () => {
    mockListAll.mockResolvedValue(err(ERRORS.DATABASE_ERROR));
    expect((await getFeedHealth(NOW)).isErr()).toBe(true);
  });
});

describe('getSafetyHealth', () => {
  it.each([
    ['nothing is waiting', null, 'ok'],
    ['a send is under way', '2026-12-08 14:55:00', 'ok'],
    ['a notification has been stuck', '2026-12-08 14:40:00', 'late'],
  ])('when %s', async (_case, waitingSince, status) => {
    mockListAll.mockResolvedValue(ok(healthy));
    mockOldestWaiting.mockResolvedValue(ok(waitingSince));
    const health = (await getSafetyHealth(NOW))._unsafeUnwrap();

    expect(health.status).toBe(status);
    expect(health.notifications.status).toBe(status);
  });
});
