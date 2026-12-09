import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { err, ok } from 'neverthrow';

import { ERRORS } from '../utils/errors.js';

const listActive = jest.fn<() => Promise<unknown>>();
const listRoadClosures = jest.fn<() => Promise<unknown>>();
const getFeedHealth = jest.fn<() => Promise<unknown>>();
const clearResponseCache = jest.fn();
jest.unstable_mockModule('./alert.controller.js', () => ({ listActive }));
jest.unstable_mockModule('./road.controller.js', () => ({ listRoadClosures }));
jest.unstable_mockModule('./source.controller.js', () => ({ getFeedHealth }));
jest.unstable_mockModule('../middleware/cache.middleware.js', () => ({ clearResponseCache }));

const { getLiveVersion } = await import('./live.controller.js');

const alert = { id: 1, severity: 'severe', headline: 'Heavy rain', expiresAt: '2026-12-08' };
const closure = { id: 7, status: 'closed', expectedOpenAt: null };

function shown(
  alerts: unknown[],
  closures: unknown[],
  available = true,
  olderReports: unknown[] = [],
): void {
  listActive.mockResolvedValue(ok({ data: alerts }));
  listRoadClosures.mockResolvedValue(ok({ available, closures, olderReports }));
}

function feed(status: 'ok' | 'late'): void {
  getFeedHealth.mockResolvedValue(ok({ status, feeds: [{ key: 'sachet-ndma', status }] }));
}

async function version(): Promise<string> {
  return (await getLiveVersion())._unsafeUnwrap().version;
}

beforeEach(async () => {
  feed('ok');
  shown([alert], [closure]);
  await version();
  clearResponseCache.mockClear();
});

describe('getLiveVersion', () => {
  it('stays the same while nothing people can see has changed', async () => {
    shown([{ ...alert, fetchedAt: 'later' }], [closure]);
    expect(await version()).toBe(await version());
    expect(clearResponseCache).not.toHaveBeenCalled();
  });

  it.each([
    ['a new warning', [alert, { ...alert, id: 2 }], [closure], true],
    ['a warning that ended', [], [closure], true],
    ['a reopened road', [alert], [{ ...closure, status: 'open' }], true],
    ['closures that can no longer be trusted', [alert], [closure], false],
    ['a closure that became an older report', [alert], [], true, [closure]],
  ])(
    'changes for %s, and drops the answers cached before it',
    async (_case, a, c, available, older = []) => {
      const before = await version();
      shown(a, c, available, older);
      expect(await version()).not.toBe(before);
      expect(clearResponseCache).toHaveBeenCalledTimes(1);
    },
  );

  it('says when the warnings feed has gone quiet', async () => {
    expect((await getLiveVersion())._unsafeUnwrap().warningsCurrent).toBe(true);
    feed('late');
    expect((await getLiveVersion())._unsafeUnwrap().warningsCurrent).toBe(false);
  });

  it('fails rather than reporting a change when the data cannot be read', async () => {
    listActive.mockResolvedValue(err(ERRORS.DATABASE_ERROR));
    expect((await getLiveVersion()).isErr()).toBe(true);
    expect(clearResponseCache).not.toHaveBeenCalled();
  });
});
