import React from 'react';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { LiveRefresh } from '@/components/live-refresh';
import { buildPageMetadata } from '@/lib/seo';
import { JsonLd, pageNodes } from '@/features/seo';
import { AlertCard } from '@/features/alerts/components';
import { fetchActiveAlerts, fetchRecentAlerts } from '@/features/alerts/services';
import { TerrainMap, fetchAlertFeatures } from '@/features/map';
import { fetchRoadClosures } from '@/features/roads/services';
import { RoadClosuresPanel } from '@/features/roads/components/road-closures-panel';
import { fetchRecentSeismic } from '@/features/seismic/services';
import { SeismicPanel } from '@/features/seismic/components/seismic-panel';

const SEO = {
  title: 'Uttarakhand Weather & Disaster Alerts Today',
  description:
    'See active weather, disaster, road, river, and seismic information across Uttarakhand on one source-aware public dashboard.',
  path: '/alerts',
} as const;

export const metadata = buildPageMetadata({
  ...SEO,
  keywords: [
    'Uttarakhand weather alerts',
    'Uttarakhand disaster alerts',
    'Uttarakhand seismic activity',
  ],
});

// Fetch at request time so deploy-time failures and expired alerts are not cached as pages.
export const dynamic = 'force-dynamic';

/** Two nights of weather — long enough to rarely be empty, short enough to stay relevant. */
const RECENT_WINDOW_HOURS = 48;

/** Enough to show what is closed; /roads has the full list and its filters. */
const ROAD_CLOSURES_SHOWN = 6;

export default async function AlertsPage() {
  let alerts = null;
  let alertFeatures = null;
  let error = null;

  const [listResult, mapResult, seismicResult, recentResult, roadsResult] =
    await Promise.allSettled([
      // Never the site's cache, which hands out its old copy once more after a quiet spell. The
      // API answers this from its own cache, and clears that when a warning changes.
      fetchActiveAlerts(undefined, 50, undefined, { cache: 'no-store' }),
      fetchAlertFeatures(),
      fetchRecentSeismic(10),
      fetchRecentAlerts(RECENT_WINDOW_HOURS, 20),
      fetchRoadClosures(),
    ]);

  if (listResult.status === 'fulfilled') {
    alerts = listResult.value;
  } else {
    const caught = listResult.reason;
    error = caught instanceof Error ? caught.message : 'Failed to load alerts';
  }

  // The map is settled separately: geometry failing must never cost the reader the warnings
  // themselves, which are the safety-critical half of this page.
  if (mapResult.status === 'fulfilled') alertFeatures = mapResult.value;

  // Observed events, kept structurally separate from the warnings above — see the section
  // heading. Its failure never affects the alerts, which are the safety-critical half.
  const seismic = seismicResult.status === 'fulfilled' ? seismicResult.value : null;

  /*
   * Warnings that have already lapsed, newest first. SACHET's nowcasts last three hours, so
   * on a quiet day the active list is empty and the page read as broken. This section says
   * what the state has recently been warned about — and is kept below the active list,
   * separately headed and visibly greyed, because a lapsed warning must never be mistaken
   * for one in force.
   */
  const recent = recentResult.status === 'fulfilled' ? recentResult.value : null;

  // PWD's closures. A failed fetch stays null, which the panel words as "could not be loaded",
  // never as "no closures" (RD-1).
  const roads = roadsResult.status === 'fulfilled' ? roadsResult.value : null;

  const mappedCount = alertFeatures?.features.length ?? 0;
  // Any feature drawn at district precision changes what the map is allowed to claim.
  const anyDistrictExtent =
    alertFeatures?.features.some((feature) => feature.properties.extent === 'district') ?? false;
  const listedCount = alerts?.length ?? 0;

  return (
    <DashboardLayout>
      <JsonLd nodes={pageNodes(SEO, 'Alerts')} />
      <LiveRefresh renderedAt={Date.now()} />
      <div className="relative min-h-screen bg-bg-light">
        {/* Backdrop for the glass cards. Fixed so it does not scroll with them, and low
            enough in opacity that it never competes with warning text. */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_15%_-10%,rgba(56,102,181,0.10),transparent),radial-gradient(50rem_35rem_at_95%_10%,rgba(194,16,27,0.07),transparent)]"
        />
        {/* Header */}
        <div className="bg-bg-dark px-4 py-6 text-text-dark sm:px-6 md:py-8">
          <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl md:text-4xl">
            Live Alerts
          </h1>
          <p className="mt-1.5 text-sm text-text-dark/70 sm:mt-2 sm:text-base">
            Weather, disaster, road &amp; river alerts across Uttarakhand
          </p>
        </div>

        {/* Content */}
        <div className="px-4 py-5 sm:px-6 md:py-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
              <p className="font-semibold">Unable to load alerts</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          )}

          {/* The warnings on the terrain they cover.
              No district layer here: on this page the subject is the warning, and filled
              districts underneath would compete with it — and make a district look alerted
              when it is not. Clicking a warning opens its detail; nothing navigates away. */}
          {alertFeatures !== null && mappedCount > 0 && (
            <div className="mb-6">
              <TerrainMap
                districts={null}
                alerts={alertFeatures}
                showDistricts={false}
                navigateOnClick={false}
                fitToAlerts
              />
              <p className="mt-2 text-xs leading-relaxed text-text-light/60">
                Select a highlighted area for that warning&rsquo;s details.{' '}
                {/* Captioned from the data, never assumed. Describing district extent as the
                    authority's published polygon would overstate a warning's reach, which on
                    a safety map is the expensive direction to be wrong in. */}
                {anyDistrictExtent ? (
                  <>
                    Shaded areas are the <strong>districts</strong> each warning names, not the
                    precise area the authority published — a warning for one valley is drawn over
                    the whole district. SACHET&rsquo;s polygon service is currently unavailable.
                  </>
                ) : (
                  <>
                    Shaded areas are the extent the issuing authority published — they are not
                    district boundaries.
                  </>
                )}
                {mappedCount < listedCount && (
                  <>
                    {' '}
                    {listedCount - mappedCount} further alert
                    {listedCount - mappedCount !== 1 ? 's are' : ' is'} active but state their area
                    only in words, so they appear in the list below and not on the map.
                  </>
                )}
              </p>
            </div>
          )}

          {alerts === null ? (
            /* A failed fetch is NOT an all-clear. This block used to render "No active
               alerts / All systems normal" whenever `alerts` was null — which is exactly
               what happens when the API is unreachable. During an outage the public alerts
               page was telling people there were no warnings. Never merge these two states. */
            <div className="rounded-lg border border-warning/50 bg-warning-soft/60 px-4 py-5">
              <p className="font-semibold text-text-light">Alerts could not be loaded</p>
              <p className="mt-1 text-sm leading-relaxed text-text-light/80">
                This is a problem with this page, not an all-clear. There may be active warnings
                that are not shown here. Check SACHET (sachet.ndma.gov.in) or your district
                administration before making any decision.
              </p>
            </div>
          ) : alerts.length === 0 ? (
            <div className="py-10 text-center sm:py-12">
              <p className="mb-1 font-semibold text-text-light">
                No active alerts in the latest stored data
              </p>
              <p className="text-sm text-text-light/60">
                The alert feed may be delayed. Check SACHET or your district administration for
                current warnings.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-text-light/70">
                Showing {alerts.length} active alert{alerts.length !== 1 ? 's' : ''}
              </p>

              <div className="space-y-3">
                {alerts.map((alert, index) => (
                  <AlertCard key={alert.id} alert={alert} index={index} />
                ))}
              </div>
            </div>
          )}

          {/* Road facts from PWD, under their own heading: a closure is not a warning. */}
          <section className="mt-8 space-y-3" aria-labelledby="road-closures-heading">
            <h2
              id="road-closures-heading"
              className="text-sm font-semibold uppercase tracking-wide text-text-light/70"
            >
              Road closures
            </h2>
            <RoadClosuresPanel
              report={roads}
              now={new Date()}
              limit={ROAD_CLOSURES_SHOWN}
              moreHref="/roads"
            />
          </section>

          {recent !== null && recent.length > 0 && (
            <section className="mt-8" aria-labelledby="recent-alerts-heading">
              <h2
                id="recent-alerts-heading"
                className="text-sm font-semibold uppercase tracking-wide text-text-light/70"
              >
                Recently expired &middot; last {RECENT_WINDOW_HOURS} hours
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-text-light/60">
                These warnings have <strong>lapsed</strong> and are shown for context only. They are
                not in force. Newest first.
              </p>

              {/* Greyed as a block, so no single card can be mistaken for the live list
                  above even at a glance across the room. */}
              <div className="mt-3 space-y-3 opacity-75 grayscale-[0.35]">
                {recent.map((alert, index) => (
                  <AlertCard key={alert.id} alert={alert} index={index} expired />
                ))}
              </div>
            </section>
          )}

          {/* Below the warnings, and visually separated from them. An earthquake that has
              already happened is not a warning, and the two must not read as one list. */}
          {seismic !== null && (
            <div className="mt-8">
              <SeismicPanel data={seismic} />
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
