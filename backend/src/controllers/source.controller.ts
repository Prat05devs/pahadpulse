import { err, ok, type Result } from 'neverthrow';

import { CRITICAL_FEEDS, NOTIFICATIONS_LATE_AFTER_MINUTES } from '../config/constants.js';
import type { Source, SourceForOperator } from '../models/source.model.js';
import { NotificationRepository } from '../repositories/notification.repository.js';
import { SourceRepository } from '../repositories/source.repository.js';
import { getConnector } from '../services/ingestion/connector.js';
import {
  fetchImdCapFeedStatus,
  type ImdCapFeedStatus,
} from '../services/ingestion/connectors/imd-cap.connector.js';
import { toIsoUtc } from '../utils/datetime.js';
import type { RequestError } from '../utils/errors.js';

/**
 * The public registry.
 *
 * Public on purpose: the transparency promise requires that the source list itself be
 * inspectable, not just the figures derived from it. Credentials and endpoint paths are
 * never in this shape — see `Source` in the model.
 */
export async function listSources(now?: Date): Promise<Result<Source[], RequestError>> {
  return SourceRepository.listAll(now);
}

export async function getSourceByKey(
  key: string,
  now?: Date,
): Promise<Result<Source, RequestError>> {
  return SourceRepository.findByKey(key, now);
}

export interface FeedHealth {
  status: 'ok' | 'late';
  feeds: { key: string; status: 'ok' | 'late'; lastSuccessAt: string | null }[];
}

export interface SafetyHealth extends FeedHealth {
  /** `late` when something has been waiting to be sent for too long. */
  notifications: { status: 'ok' | 'late'; waitingSince: string | null };
}

/**
 * Whether the feeds people rely on for safety are still arriving.
 *
 * `/health` only says the process is up, and it stayed green for days while the NDMA feed was
 * failing. This is what an uptime monitor should watch.
 */
export async function getFeedHealth(
  now: Date = new Date(),
): Promise<Result<FeedHealth, RequestError>> {
  const sources = await SourceRepository.listAll(now);
  if (sources.isErr()) return err(sources.error);

  const feeds = CRITICAL_FEEDS.map(({ key, maxSilenceMinutes }) => {
    const source = sources.value.find((candidate) => candidate.key === key);
    const lastSuccessAt = toIsoUtc(source?.lastSuccessAt ?? null);
    const isLate =
      lastSuccessAt === null ||
      now.getTime() - new Date(lastSuccessAt).getTime() > maxSilenceMinutes * 60 * 1000;
    return { key, status: isLate ? ('late' as const) : ('ok' as const), lastSuccessAt };
  });
  return ok({ status: feeds.some((feed) => feed.status === 'late') ? 'late' : 'ok', feeds });
}

/** The feeds, and whether notifications about them are getting out. */
export async function getSafetyHealth(
  now: Date = new Date(),
): Promise<Result<SafetyHealth, RequestError>> {
  const health = await getFeedHealth(now);
  if (health.isErr()) return err(health.error);
  const oldest = await NotificationRepository.oldestWaitingSince();
  if (oldest.isErr()) return err(oldest.error);

  const waitingSince = toIsoUtc(oldest.value);
  const isLate =
    waitingSince !== null &&
    now.getTime() - new Date(waitingSince).getTime() > NOTIFICATIONS_LATE_AFTER_MINUTES * 60 * 1000;
  return ok({
    ...health.value,
    status: isLate ? 'late' : health.value.status,
    notifications: { status: isLate ? 'late' : 'ok', waitingSince },
  });
}

export async function getImdCapLiveStatus(
  now?: Date,
): Promise<Result<ImdCapFeedStatus, RequestError>> {
  return fetchImdCapFeedStatus(now);
}

/**
 * Operator view: adds the metadata caveats, the enable flag and connector status.
 *
 * Not exposed over HTTP yet — there is no way to authenticate an operator until the
 * `accounts` module exists. Reached today through the ingest CLI. See datasets.md §8.
 */
export async function listSourcesForOperator(
  now?: Date,
): Promise<Result<SourceForOperator[], RequestError>> {
  const sources = await SourceRepository.listAll(now);
  if (sources.isErr()) return err(sources.error);

  const rows: SourceForOperator[] = [];
  for (const source of sources.value) {
    const detail = await SourceRepository.findRowByKey(source.key);
    if (detail.isErr()) return err(detail.error);

    const connector = getConnector(source.key);
    rows.push({
      ...source,
      id: detail.value.id,
      metadataNote: detail.value.metadata_note,
      isEnabled: detail.value.is_enabled,
      hasConnector: connector !== undefined,
      connectorAvailable: connector?.isAvailable ?? false,
      connectorUnavailableReason: connector?.unavailableReason ?? null,
    });
  }
  return ok(rows);
}
