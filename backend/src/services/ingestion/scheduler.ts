import { ok, type Result } from 'neverthrow';

import {
  INGESTION_RUN_RETENTION_DAYS,
  INGESTION_SCHEDULE,
  NOTIFY,
} from '../../config/constants.js';
import { DeviceRepository } from '../../repositories/device.repository.js';
import { NotificationRepository } from '../../repositories/notification.repository.js';
import { SourceRepository } from '../../repositories/source.repository.js';
import { RunStatus } from '../../types/dataset.js';
import { describeError } from '../../utils/describe-error.js';
import type { RequestError } from '../../utils/errors.js';
import createLogger from '../../utils/logger.js';
import { announceEvents, announceTrips, announceWarnings } from '../notifications/announce.js';
import { reconcilePushReceipts } from '../notifications/receipts.js';
import { rollupObservations } from '../observation-rollup.service.js';
import { runSource } from './runner.js';

const logger = createLogger('@ingestion.scheduler');

/**
 * The in-process ingestion scheduler.
 *
 * WHY IN-PROCESS. Render cron jobs are billed per service with a monthly minimum, and the
 * GitHub Actions workflow that replaced them stopped the day the account was locked for
 * billing — every scheduled run failed before it started, and the data froze without
 * anyone noticing. The API is already a long-running process with a database pool, so it
 * runs the same connectors itself. On Render's free plan it stays awake because an external
 * pinger (cron-job.org) requests `/health` every 10 minutes; see project/operations.md.
 *
 * SINGLE INSTANCE. Every API instance with `SCHEDULER_ENABLED=true` runs every job. The
 * source-row lock in `startRun` stops two instances ingesting the same source at once, but
 * they would still duplicate work. Scale out only with the flag on exactly one instance.
 *
 * NOT HERE: the weekly reference refresh (`openstreetmap`, `openstreetmap-roads`). The
 * boundary and village pass holds the whole state's geometry in memory for over a minute,
 * which on a 512 MB instance risks taking the API down with it. It runs by hand.
 */

export interface ScheduledJob {
  /** Log name. For source jobs, the registry key the job ingests. */
  name: string;
  intervalMs: number;
  /** The registry source this job ingests, or null for a job that is a `task`. */
  sourceKey: string | null;
  task?: () => Promise<Result<unknown, RequestError>>;
}

/** Keeps the tables that grow every day under control. */
async function nightlyCleanup(): Promise<Result<unknown, RequestError>> {
  const results = [
    await rollupObservations(),
    await SourceRepository.pruneRuns(INGESTION_RUN_RETENTION_DAYS),
    await NotificationRepository.prune(NOTIFY.RETENTION_DAYS),
  ];
  return results.find((result) => result.isErr()) ?? ok(undefined);
}

/** Briefs travellers about to leave, and forgets the trips that are over. */
async function tripBriefings(): Promise<Result<unknown, RequestError>> {
  const briefed = await announceTrips();
  const pruned = await DeviceRepository.pruneTrips(NOTIFY.TRIP_AFTER_HOURS);
  return briefed.isErr() ? briefed : pruned;
}

/**
 * Official warnings and telling people about them, in a lane of their own: a slow weather or
 * road fetch can take minutes, and a flood warning must not wait behind it. In this order, so
 * a warning is announced in the same pass that reads it.
 */
export const URGENT_JOBS: readonly ScheduledJob[] = [
  { name: 'sachet-ndma', intervalMs: INGESTION_SCHEDULE.ALERTS_MS, sourceKey: 'sachet-ndma' },
  {
    name: 'announce-warnings',
    intervalMs: NOTIFY.INTERVAL_MS,
    sourceKey: null,
    task: announceWarnings,
  },
  { name: 'trip-briefings', intervalMs: NOTIFY.INTERVAL_MS, sourceKey: null, task: tripBriefings },
];

/** Everything else, one at a time. Order is priority when several jobs are due at once. */
export const ROUTINE_JOBS: readonly ScheduledJob[] = [
  // GDACS scores events over days; half-hourly keeps the scores current.
  { name: 'gdacs', intervalMs: INGESTION_SCHEDULE.GDACS_MS, sourceKey: 'gdacs' },
  // Felt within seconds and looked up within minutes; USGS also revises magnitude for hours.
  {
    name: 'usgs-earthquakes',
    intervalMs: INGESTION_SCHEDULE.SEISMIC_MS,
    sourceKey: 'usgs-earthquakes',
  },
  // Fires spread within hours; each satellite pass is worth seeing as soon as FIRMS has it.
  { name: 'nasa-firms', intervalMs: INGESTION_SCHEDULE.FIRES_MS, sourceKey: 'nasa-firms' },
  // Road closures change within the hour, and a reopened road shown as closed is its own
  // misinformation.
  {
    name: 'pwd-uk-road-closures',
    intervalMs: INGESTION_SCHEDULE.ROAD_CLOSURES_MS,
    sourceKey: 'pwd-uk-road-closures',
  },
  // After the three sources it announces, and before the slower weather fetches.
  {
    name: 'announce-events',
    intervalMs: NOTIFY.INTERVAL_MS,
    sourceKey: null,
    task: announceEvents,
  },
  // Open-Meteo refreshes its model hourly; faster polling re-reads unchanged numbers.
  { name: 'open-meteo', intervalMs: INGESTION_SCHEDULE.WEATHER_MS, sourceKey: 'open-meteo' },
  {
    name: 'open-meteo-air-quality',
    intervalMs: INGESTION_SCHEDULE.AIR_QUALITY_MS,
    sourceKey: 'open-meteo-air-quality',
  },
  {
    name: 'nightly-cleanup',
    intervalMs: INGESTION_SCHEDULE.ROLLUP_MS,
    sourceKey: null,
    task: nightlyCleanup,
  },
  {
    name: 'push-receipts',
    intervalMs: NOTIFY.RECEIPTS_MS,
    sourceKey: null,
    task: reconcilePushReceipts,
  },
];

/** `last_run_at` is a naive UTC string from the driver, as elsewhere in the repository. */
function parseUtc(value: string | null): Date | null {
  if (value === null) return null;
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * When each job last ran, seeded from the run log so a restart does not re-ingest
 * everything and a long sleep catches up. Any trigger counts — a run from the CLI resets
 * the clock just as a scheduled one does. Tasks keep no run log, so they are unseeded and run
 * once on boot; each is idempotent.
 */
export async function seedLastRuns(jobs: readonly ScheduledJob[]): Promise<Map<string, Date>> {
  const lastRuns = new Map<string, Date>();
  const sources = await SourceRepository.listAll();
  if (sources.isErr()) {
    // Not fatal: with nothing seeded every job is due, which is the safe direction.
    logger.warn('could not read the run log; treating every job as due', {
      code: sources.error.code,
    });
    return lastRuns;
  }
  for (const job of jobs) {
    const source = sources.value.find((s) => s.key === job.sourceKey);
    const lastRunAt = parseUtc(source?.lastRunAt ?? null);
    if (lastRunAt !== null) lastRuns.set(job.name, lastRunAt);
  }
  return lastRuns;
}

/**
 * A job is due once its interval has passed since it last ran, less one tick of slack so
 * a job does not slide a whole tick later every cycle.
 */
export function dueJobs(
  jobs: readonly ScheduledJob[],
  lastRuns: ReadonlyMap<string, Date>,
  now: Date,
): ScheduledJob[] {
  return jobs.filter((job) => {
    const lastRun = lastRuns.get(job.name);
    if (lastRun === undefined) return true;
    return now.getTime() - lastRun.getTime() >= job.intervalMs - INGESTION_SCHEDULE.TICK_MS;
  });
}

async function runJob(job: ScheduledJob): Promise<void> {
  if (job.task !== undefined) {
    const result = await job.task();
    if (result.isErr()) {
      logger.warn('scheduled task failed', { job: job.name, code: result.error.code });
    }
    return;
  }
  if (job.sourceKey === null) return;
  const report = await runSource(job.sourceKey, 'scheduler');
  if (report.isErr()) {
    logger.error('scheduled run could not start', { job: job.name, code: report.error.code });
    return;
  }
  if (report.value.status === RunStatus.Failed) {
    // The runner has already recorded the failure; the next interval retries it.
    logger.warn('scheduled run failed', { job: job.name, notes: report.value.notes });
  }
}

/**
 * Runs every due job, one at a time, recording each as run when it STARTS — a job that
 * fails waits a full interval before retrying rather than hammering a broken upstream
 * every tick. `shouldContinue` lets a shutdown stop the queue between jobs.
 */
export async function runDueJobs(
  jobs: readonly ScheduledJob[],
  lastRuns: Map<string, Date>,
  now: () => Date = () => new Date(),
  shouldContinue: () => boolean = () => true,
): Promise<void> {
  for (const job of dueJobs(jobs, lastRuns, now())) {
    if (!shouldContinue()) return;
    lastRuns.set(job.name, now());
    try {
      await runJob(job);
    } catch (error) {
      // Connectors and the runner return errors as values, but this loop outlives any one
      // job: a throw that escaped here would be an unhandled rejection in the API process.
      logger.error('scheduled job threw', { job: job.name, error: describeError(error) });
    }
  }
}

export interface Scheduler {
  /** Stops scheduling and resolves once the job in flight, if any, has finished. */
  stop(): Promise<void>;
}

/** One lane: its jobs run one at a time, independently of any other lane. */
function startLane(jobs: readonly ScheduledJob[]): Scheduler {
  let stopped = false;
  let inFlight: Promise<void> = Promise.resolve();
  let busy = false;
  let lastRuns: Map<string, Date> | null = null;

  const tick = (): void => {
    // A tick that lands while the previous one is still working is skipped, not queued:
    // the next tick re-evaluates what is due anyway.
    if (busy || stopped) return;
    busy = true;
    inFlight = (async () => {
      lastRuns ??= await seedLastRuns(jobs);
      await runDueJobs(jobs, lastRuns, undefined, () => !stopped);
    })()
      .catch((error: unknown) => {
        logger.error('scheduler tick failed', { error: describeError(error) });
      })
      .finally(() => {
        busy = false;
      });
  };

  const timer = setInterval(tick, INGESTION_SCHEDULE.TICK_MS);
  // Never hold the process open on the timer alone; the HTTP server does that.
  timer.unref();
  logger.info('scheduler started', { jobs: jobs.map((job) => job.name) });
  tick();

  return {
    stop: async () => {
      stopped = true;
      clearInterval(timer);
      await inFlight;
      logger.info('scheduler stopped');
    },
  };
}

export function startScheduler(
  lanes: readonly (readonly ScheduledJob[])[] = [URGENT_JOBS, ROUTINE_JOBS],
): Scheduler {
  const running = lanes.map(startLane);
  return {
    stop: async () => {
      await Promise.all(running.map((lane) => lane.stop()));
    },
  };
}
