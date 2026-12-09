import { createHash } from 'node:crypto';

import { err, ok, type Result } from 'neverthrow';

import { clearResponseCache } from '../middleware/cache.middleware.js';
import type { RequestError } from '../utils/errors.js';
import * as alertController from './alert.controller.js';
import * as roadController from './road.controller.js';
import * as sourceController from './source.controller.js';

const WARNINGS_FEED = 'sachet-ndma';

/** More than have ever been in force at once; beyond it a change in the rest goes unseen. */
const MAX_ALERTS = 100;

export interface LiveVersion {
  version: string;
  /** False when the warnings feed has gone quiet: an empty list then proves nothing. */
  warningsCurrent: boolean;
}

let lastVersion: string | null = null;

/**
 * A short code that changes whenever the warnings or road closures people can see change.
 *
 * Open screens ask for this instead of their whole content. An unchanged answer is about a
 * hundred bytes from the cache; the home page is 49 KB. It is computed from what the public
 * endpoints serve, so it cannot disagree with them.
 */
export async function getLiveVersion(
  now: Date = new Date(),
): Promise<Result<LiveVersion, RequestError>> {
  const [alerts, roads, health] = await Promise.all([
    alertController.listActive({ cursor: Number.MAX_SAFE_INTEGER, limit: MAX_ALERTS }, now),
    roadController.listRoadClosures(null, now),
    sourceController.getFeedHealth(now),
  ]);
  if (alerts.isErr()) return err(alerts.error);
  if (roads.isErr()) return err(roads.error);
  if (health.isErr()) return err(health.error);
  const warningsCurrent = health.value.feeds.some(
    (feed) => feed.key === WARNINGS_FEED && feed.status === 'ok',
  );

  const shown = [
    alerts.value.data.map((a) => [a.id, a.severity, a.headline, a.expiresAt]),
    roads.value.available,
    roads.value.closures.map((c) => [c.id, c.status, c.expectedOpenAt]),
    roads.value.olderReports.map((c) => c.id),
  ];
  const version = createHash('sha256').update(JSON.stringify(shown)).digest('hex').slice(0, 16);

  // Otherwise a screen told "this changed" could be handed the cached answer from before it.
  if (lastVersion !== null && lastVersion !== version) clearResponseCache();
  lastVersion = version;
  return ok({ version, warningsCurrent });
}
