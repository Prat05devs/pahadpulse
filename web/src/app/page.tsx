import React from 'react';
import Link from 'next/link';
import { AlertCircle } from 'lucide-react';
import { buildPageMetadata } from '@/lib/seo';
import {
  JsonLd,
  QuickAnswers,
  datasetNode,
  faqNodes,
  fetchStateFacts,
  pageNodes,
  stateFaq,
  temporalRange,
} from '@/features/seo';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { fetchAlertFeatures, fetchDistrictFeatures } from '@/features/map';
import { fetchRecentAlerts } from '@/features/alerts/services';
import {
  DistrictOverviewGrid,
  DecisionToolsShowcase,
  LiveCounters,
  MapStage,
  QuickAccessGrid,
  SourceStatusPanel,
  StateOverviewCard,
} from '@/features/dashboard/components';
import {
  fetchAllDistricts,
  fetchImdCapLiveStatus,
  fetchLiveCounters,
  fetchStateOverview,
} from '@/features/dashboard/services';

const SEO = {
  title: 'Uttarakhand Weather, Roads & District Data',
  description:
    'Uttarakhand weather alerts, road status, travel checks and facts for all 13 districts in one place, built on publicly available data with every figure linked to its source.',
  path: '/',
} as const;

export const metadata = buildPageMetadata({
  ...SEO,
  keywords: [
    'Uttarakhand live dashboard',
    'Uttarakhand public data',
    'Uttarakhand intelligence platform',
  ],
});

/**
 * Two minutes. The home page carries the active-alert count, so it follows the alerts
 * page's caution rather than the hourly cadence of the weather and Census figures beside it.
 */
export const revalidate = 120;

export default async function HomePage() {
  let counters = null;
  let overview = null;
  let districts = null;
  let error = null;
  let imdStatus = null;
  let imdStatusError = null;
  let districtFeatures = null;
  let alertFeatures = null;
  let mapError: string | null = null;

  const [dashboardResult, imdStatusResult, mapResult, recentAlertsResult, stateFactsResult] =
    await Promise.allSettled([
      Promise.all([fetchLiveCounters(), fetchStateOverview(), fetchAllDistricts()]),
      fetchImdCapLiveStatus(),
      // Settled independently: the map failing must not take the dashboard's figures with it.
      Promise.all([fetchDistrictFeatures(), fetchAlertFeatures()]),
      // Context for a quiet day, never a substitute for the live count above it.
      fetchRecentAlerts(48, 20),
      // The answers below the dashboard. Settled on its own: without it the page loses only
      // the answers, and the structured data shrinks to the page itself.
      fetchStateFacts(),
    ]);

  const recentAlertCount =
    recentAlertsResult.status === 'fulfilled' ? recentAlertsResult.value.length : null;

  const stateFacts = stateFactsResult.status === 'fulfilled' ? stateFactsResult.value : null;
  // Only when the dashboard renders: the answers sit inside it, and FAQ markup must describe
  // answers a reader can see.
  const faq =
    stateFacts === null || dashboardResult.status !== 'fulfilled' ? [] : stateFaq(stateFacts.facts);
  const structuredData = [
    ...pageNodes(SEO, []),
    ...faqNodes(SEO.path, faq),
    ...(stateFacts === null || stateFacts.measured.length === 0
      ? []
      : [
          datasetNode({
            path: SEO.path,
            name: 'Uttarakhand state figures: population, literacy, income, area and forest',
            description:
              'Headline figures for the state of Uttarakhand, India: population (Census 2011 and the official 2026 projection), literacy rate (Census 2011 and PLFS), per-capita income, area, forest cover, villages and schools. Each value is dated and linked to the department that published it.',
            values: stateFacts.measured,
            basedOn: stateFacts.basedOn,
            temporalCoverage: temporalRange(
              stateFacts.measured.flatMap((value) => (value.date ? [value.date] : []))
            ),
            keywords: ['Uttarakhand', 'population', 'literacy rate', 'per capita income'],
          }),
        ]),
  ];

  if (mapResult.status === 'fulfilled') {
    [districtFeatures, alertFeatures] = mapResult.value;
  } else {
    const caughtError = mapResult.reason;
    mapError = caughtError instanceof Error ? caughtError.message : 'map data unavailable';
  }

  if (dashboardResult.status === 'fulfilled') {
    [counters, overview, districts] = dashboardResult.value;
  } else {
    const caughtError = dashboardResult.reason;
    error =
      caughtError instanceof Error
        ? caughtError.message
        : 'Dashboard data is temporarily unavailable.';
  }

  if (imdStatusResult.status === 'fulfilled') {
    imdStatus = imdStatusResult.value;
  } else {
    const caughtError = imdStatusResult.reason;
    imdStatusError =
      caughtError instanceof Error
        ? caughtError.message
        : 'The IMD CAP live source check is temporarily unavailable.';
  }

  return (
    <DashboardLayout>
      <JsonLd nodes={structuredData} />
      <div className="min-h-full">
        <div className="lg:relative">
          {!counters || !overview || !districts ? (
            <section
              className="surface-card mx-4 my-6 flex flex-col items-start gap-4 p-6 sm:mx-6 sm:flex-row lg:mx-8"
              role="alert"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <AlertCircle className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">Live data is taking longer than expected</h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {error ||
                    'The dashboard could not reach the data service. Please try again shortly.'}
                </p>
              </div>
            </section>
          ) : (
            <>
              {/* The map is the page on desktop: full-bleed, with the figures floating in
                  its corners. Below `lg` it returns to normal flow with the cards stacked
                  beneath it — see MapStage for why that inversion is not optional. */}
              <MapStage
                districts={districtFeatures}
                alerts={alertFeatures}
                counters={counters}
                overview={overview}
                mapError={mapError}
                recentAlertCount={recentAlertCount}
              />

              {/* Everything below scrolls under the map. The floating cards are a summary,
                  not a replacement: the full figures with their sources stay here, because
                  a card with room for three numbers cannot carry provenance for eight. */}
              <div className="mx-auto max-w-7xl space-y-10 px-4 pb-6 pt-8 sm:px-6 md:space-y-12 lg:px-8">
                <LiveCounters data={counters} />

                <div className="pp-rise" style={{ '--pp-delay': '120ms' } as React.CSSProperties}>
                  <StateOverviewCard data={overview} />
                </div>

                <div className="pp-rise" style={{ '--pp-delay': '180ms' } as React.CSSProperties}>
                  <DecisionToolsShowcase />
                </div>

                <div className="pp-rise" style={{ '--pp-delay': '200ms' } as React.CSSProperties}>
                  <QuickAccessGrid />
                </div>
                <DistrictOverviewGrid districts={districts} />

                <QuickAnswers
                  id="uttarakhand-in-brief"
                  title="Uttarakhand in brief"
                  description="Short answers to the questions people ask most, each with its source and the period it describes."
                  entries={faq}
                />

                {/* Connection health sits after the data it describes: it explains where the
                    figures above came from, so leading with it buried the dashboard. */}
                <div className="pp-rise" style={{ '--pp-delay': '280ms' } as React.CSSProperties}>
                  <SourceStatusPanel status={imdStatus} error={imdStatusError} />
                </div>
              </div>
            </>
          )}
        </div>

        <footer className="border-t border-border">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            {/* The disclaimer is on the page a reader lands on, not only in the policy
                pages: Pahad Pulse presents government information, and whose platform this
                is not has to be answerable without hunting for it. */}
            <p>
              Official sources are shown alongside every published figure —{' '}
              <Link href="/sources" className="font-medium text-accent hover:underline">
                see all data sources
              </Link>
              . Pahad Pulse is an independent platform, not a Government of Uttarakhand application.
            </p>
            <p>Proudly making Uttarakhand’s public data useful for everyone.</p>
          </div>
        </footer>
      </div>
    </DashboardLayout>
  );
}
