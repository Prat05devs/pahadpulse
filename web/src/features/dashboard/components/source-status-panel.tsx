import React from 'react';
import Link from 'next/link';
import type { Source } from '@/features/sources/schemas';

/**
 * The feeds that are polled through the day, in the order a reader cares about them.
 *
 * `lateAfterMinutes` allows a couple of missed polls before a feed is called delayed, so one
 * slow response upstream does not raise a warning here. The API's own `freshness` is not used:
 * it calls a half-hourly feed stale between two healthy polls.
 */
const LIVE_FEEDS = [
  { key: 'sachet-ndma', label: 'Official warnings', lateAfterMinutes: 30 },
  { key: 'pwd-uk-road-closures', label: 'Road closures', lateAfterMinutes: 45 },
  { key: 'open-meteo', label: 'Weather', lateAfterMinutes: 180 },
  { key: 'open-meteo-air-quality', label: 'Air quality', lateAfterMinutes: 180 },
  { key: 'usgs-earthquakes', label: 'Earthquakes', lateAfterMinutes: 180 },
  { key: 'nasa-firms', label: 'Forest fire detections', lateAfterMinutes: 120 },
] as const;

interface SourceStatusPanelProps {
  /** Null when the registry could not be read. */
  sources: readonly Source[] | null;
  now: Date;
}

/** The API sends UTC as 'YYYY-MM-DD HH:mm:ss'. */
const parseUtc = (value: string) => new Date(`${value.replace(' ', 'T')}Z`);

const formatIst = (date: Date) =>
  date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });

export function SourceStatusPanel({ sources, now }: SourceStatusPanelProps) {
  const feeds = LIVE_FEEDS.flatMap((feed) => {
    const source = sources?.find((candidate) => candidate.key === feed.key);
    if (source === undefined) return [];
    const updatedAt = source.lastSuccessAt === null ? null : parseUtc(source.lastSuccessAt);
    const isCurrent =
      updatedAt !== null &&
      now.getTime() - updatedAt.getTime() <= feed.lateAfterMinutes * 60 * 1000;
    return [{ ...feed, source, updatedAt, isCurrent }];
  });

  return (
    <section aria-labelledby="source-status-heading">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted-foreground">
          Data connections
        </p>
        <h2 id="source-status-heading" className="mt-1 text-xl font-semibold tracking-tight">
          Live source status
        </h2>
      </div>

      {feeds.length === 0 ? (
        <p className="surface-card p-5 text-sm text-muted-foreground">
          The status of the live sources could not be loaded just now.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {feeds.map(({ key, label, source, updatedAt, isCurrent }) => (
            <li key={key} className="surface-card p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{label}</h3>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                    isCurrent ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${isCurrent ? 'bg-success' : 'bg-warning'}`}
                    aria-hidden="true"
                  />
                  {isCurrent ? 'Connected' : 'Delayed'}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">{source.department.en}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {updatedAt === null ? (
                  'No update received yet'
                ) : (
                  <>
                    Last checked{' '}
                    <time dateTime={updatedAt.toISOString()}>{formatIst(updatedAt)} IST</time>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        India Meteorological Department warnings for Uttarakhand reach Pahad Pulse through NDMA.{' '}
        <Link href="/sources" className="font-medium text-accent hover:underline">
          See every source
        </Link>
      </p>
    </section>
  );
}
