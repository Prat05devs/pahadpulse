import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { err, ok } from 'neverthrow';

import type { Source } from '../../models/source.model.js';
import type { ISourceRepository } from '../../repositories/source.repository.js';
import { RunStatus } from '../../types/dataset.js';
import { ERRORS } from '../../utils/errors.js';
import type { RunReport } from './runner.js';

const mockRepo = {
  listAll: jest.fn<ISourceRepository['listAll']>(),
  pruneRuns: jest.fn<ISourceRepository['pruneRuns']>(),
};
const mockRunSource = jest.fn<(key: string, triggeredBy?: string) => Promise<unknown>>();
const mockRollup = jest.fn<() => Promise<unknown>>();

jest.unstable_mockModule('../../repositories/source.repository.js', () => ({
  SourceRepository: mockRepo,
}));
jest.unstable_mockModule('./runner.js', () => ({ runSource: mockRunSource }));
jest.unstable_mockModule('../observation-rollup.service.js', () => ({
  rollupObservations: mockRollup,
}));

const mockPruneNotifications = jest.fn<(days: number) => Promise<unknown>>();
const mockPruneTrips = jest.fn<(hours: number) => Promise<unknown>>();
jest.unstable_mockModule('../../repositories/notification.repository.js', () => ({
  NotificationRepository: { prune: mockPruneNotifications },
}));
jest.unstable_mockModule('../../repositories/device.repository.js', () => ({
  DeviceRepository: { pruneTrips: mockPruneTrips },
}));

const announce = {
  announceWarnings: jest.fn<() => Promise<unknown>>(),
  announceTrips: jest.fn<() => Promise<unknown>>(),
  announceEvents: jest.fn<() => Promise<unknown>>(),
};
jest.unstable_mockModule('../notifications/announce.js', () => announce);
jest.unstable_mockModule('../notifications/receipts.js', () => ({
  reconcilePushReceipts: jest.fn(() => Promise.resolve(ok({}))),
}));

const { dueJobs, ROUTINE_JOBS, runDueJobs, seedLastRuns, startScheduler, URGENT_JOBS } =
  await import('./scheduler.js');
type ScheduledJob = import('./scheduler.js').ScheduledJob;

const MINUTE = 60 * 1000;
const NOW = new Date('2026-09-22T03:00:00.000Z');

const alerts: ScheduledJob = {
  name: 'sachet-ndma',
  intervalMs: 15 * MINUTE,
  sourceKey: 'sachet-ndma',
};
const weather: ScheduledJob = {
  name: 'open-meteo',
  intervalMs: 60 * MINUTE,
  sourceKey: 'open-meteo',
};
const mockTask = jest.fn<NonNullable<ScheduledJob['task']>>();
const rollup: ScheduledJob = {
  name: 'nightly',
  intervalMs: 24 * 60 * MINUTE,
  sourceKey: null,
  task: mockTask,
};

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * MINUTE);
}

function report(status: RunReport['status']): RunReport {
  return {
    sourceKey: 'sachet-ndma',
    runId: 1,
    status,
    rowsWritten: 0,
    rowsRejected: 0,
    vintage: null,
    notes: null,
  };
}

beforeEach(() => {
  mockRepo.listAll.mockReset();
  mockRunSource.mockReset();
  mockRollup.mockReset();
  mockTask.mockReset();
  mockTask.mockResolvedValue(ok(undefined));
  mockPruneNotifications.mockReset();
  mockPruneNotifications.mockResolvedValue(ok(0));
  mockPruneTrips.mockReset();
  mockPruneTrips.mockResolvedValue(ok(0));
  for (const fn of Object.values(announce)) {
    fn.mockReset();
    fn.mockResolvedValue(ok(0));
  }
  mockRepo.pruneRuns.mockReset();
  mockRepo.pruneRuns.mockResolvedValue(ok(0));
  mockRunSource.mockResolvedValue(ok(report(RunStatus.Succeeded)));
  mockRollup.mockResolvedValue(ok({ cutoffUtc: '', daysWritten: 0, rawRowsPruned: 0 }));
});

describe('dueJobs', () => {
  it('treats a job that has never run as due', () => {
    expect(dueJobs([alerts], new Map(), NOW)).toEqual([alerts]);
  });

  it('holds a job until its interval has passed', () => {
    const lastRuns = new Map([['sachet-ndma', minutesAgo(10)]]);
    expect(dueJobs([alerts], lastRuns, NOW)).toEqual([]);
  });

  it('allows one tick of slack so a job does not drift a tick later every cycle', () => {
    const lastRuns = new Map([['sachet-ndma', minutesAgo(14)]]);
    expect(dueJobs([alerts], lastRuns, NOW)).toEqual([alerts]);
  });

  it('keeps the declared priority order when several jobs are due at once', () => {
    expect(dueJobs([alerts, weather, rollup], new Map(), NOW).map((job) => job.name)).toEqual([
      'sachet-ndma',
      'open-meteo',
      'nightly',
    ]);
  });
});

describe('seedLastRuns', () => {
  it('seeds each source job from the run log so a restart catches up rather than re-runs', async () => {
    mockRepo.listAll.mockResolvedValue(
      ok([
        { key: 'sachet-ndma', lastRunAt: '2026-09-22 02:50:00' },
        { key: 'open-meteo', lastRunAt: null },
      ] as Source[]),
    );

    const lastRuns = await seedLastRuns([alerts, weather, rollup]);

    expect(lastRuns.get('sachet-ndma')).toEqual(new Date('2026-09-22T02:50:00.000Z'));
    expect(lastRuns.has('open-meteo')).toBe(false);
    // A task keeps no run log, so it runs once on boot.
    expect(lastRuns.has('nightly')).toBe(false);
  });

  it('treats every job as due when the run log cannot be read', async () => {
    mockRepo.listAll.mockResolvedValue(err(ERRORS.DATABASE_ERROR));

    const lastRuns = await seedLastRuns([alerts, weather]);

    expect(lastRuns.size).toBe(0);
  });
});

describe('runDueJobs', () => {
  it('runs due source jobs through the runner as the scheduler, and a task directly', async () => {
    const lastRuns = new Map([['open-meteo', minutesAgo(5)]]);

    await runDueJobs([alerts, weather, rollup], lastRuns, () => NOW);

    expect(mockRunSource).toHaveBeenCalledTimes(1);
    expect(mockRunSource).toHaveBeenCalledWith('sachet-ndma', 'scheduler');
    expect(mockTask).toHaveBeenCalledTimes(1);
    expect(lastRuns.get('sachet-ndma')).toEqual(NOW);
    expect(lastRuns.get('open-meteo')).toEqual(minutesAgo(5));
  });

  it('marks a failed job as run so it waits a full interval before retrying', async () => {
    mockRunSource.mockResolvedValue(ok(report(RunStatus.Failed)));
    const lastRuns = new Map<string, Date>();

    await runDueJobs([alerts], lastRuns, () => NOW);

    expect(lastRuns.get('sachet-ndma')).toEqual(NOW);
    expect(dueJobs([alerts], lastRuns, NOW)).toEqual([]);
  });

  it('carries on to the next job when one throws', async () => {
    mockRunSource.mockRejectedValueOnce(new Error('connector blew up'));

    await runDueJobs([alerts, rollup], new Map(), () => NOW);

    expect(mockTask).toHaveBeenCalledTimes(1);
  });

  it('stops between jobs once a shutdown asks it to', async () => {
    let calls = 0;

    await runDueJobs(
      [alerts, weather],
      new Map(),
      () => NOW,
      () => calls++ === 0,
    );

    expect(mockRunSource).toHaveBeenCalledTimes(1);
  });
});

describe('the warning lane', () => {
  it('announces a warning in the same pass that reads it', async () => {
    const order: string[] = [];
    mockRunSource.mockImplementation((key) => {
      order.push(key);
      return Promise.resolve(ok(report(RunStatus.Succeeded)));
    });
    announce.announceWarnings.mockImplementation(() => {
      order.push('announce');
      return Promise.resolve(ok(1));
    });

    await runDueJobs(URGENT_JOBS, new Map(), () => NOW);

    expect(order).toEqual(['sachet-ndma', 'announce']);
  });

  it('reads warnings at least every three minutes', () => {
    const lastRuns = new Map([['sachet-ndma', minutesAgo(3)]]);
    expect(dueJobs(URGENT_JOBS, lastRuns, NOW).map((job) => job.name)).toContain('sachet-ndma');
  });

  it('does not wait for a slow job in the other lane', async () => {
    mockRepo.listAll.mockResolvedValue(ok([]));
    let finishWeather: () => void = () => undefined;
    const slowWeather = new Promise((resolve) => {
      finishWeather = () => {
        resolve(ok(report(RunStatus.Succeeded)));
      };
    });
    let warningsRead: () => void = () => undefined;
    const warnings = new Promise<void>((resolve) => {
      warningsRead = resolve;
    });
    mockRunSource.mockImplementation((key) => {
      if (key === 'open-meteo') return slowWeather;
      warningsRead();
      return Promise.resolve(ok(report(RunStatus.Succeeded)));
    });

    const scheduler = startScheduler([[weather], [alerts]]);
    await warnings;
    finishWeather();
    await scheduler.stop();

    expect(mockRunSource).toHaveBeenCalledWith('sachet-ndma', 'scheduler');
  });

  it('briefs travellers even when announcing warnings fails', async () => {
    announce.announceWarnings.mockResolvedValue(err(ERRORS.DATABASE_ERROR));
    await runDueJobs(URGENT_JOBS, new Map(), () => NOW);
    expect(announce.announceTrips).toHaveBeenCalledTimes(1);
    expect(mockPruneTrips).toHaveBeenCalledWith(24);
  });

  it('runs every job in exactly one lane', () => {
    const names = [...URGENT_JOBS, ...ROUTINE_JOBS].map((job) => job.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('the routine lane', () => {
  it('trims the tables that grow every day', async () => {
    await runDueJobs(ROUTINE_JOBS, new Map(), () => NOW);
    expect(mockRollup).toHaveBeenCalledTimes(1);
    expect(mockRepo.pruneRuns).toHaveBeenCalledWith(30);
    expect(mockPruneNotifications).toHaveBeenCalledWith(30);
  });

  it('announces events after reading their sources and before the slower weather', () => {
    const names = ROUTINE_JOBS.map((job) => job.name);
    const at = names.indexOf('announce-events');
    for (const source of ['usgs-earthquakes', 'nasa-firms', 'pwd-uk-road-closures']) {
      expect(names.indexOf(source)).toBeLessThan(at);
    }
    expect(names.indexOf('open-meteo')).toBeGreaterThan(at);
  });
});
