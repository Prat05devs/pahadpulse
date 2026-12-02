import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock3 } from 'lucide-react';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { ApiError, apiClient } from '@/lib/api';
import { z } from 'zod';
import { AreaSchema, type Area } from '@/features/dashboard/schemas';
import { ActiveAlertsSchema } from '@/features/alerts/schemas';
import { AlertCard } from '@/features/alerts/components';
import { AreaIndicatorsSchema } from '@/features/indicators/schemas';
import { WeatherDataSchema } from '@/features/weather/schemas';
import { WeatherPanel } from '@/features/weather/components';
import { TerrainMap, fetchAlertFeatures, fetchDistrictFeatures } from '@/features/map';
import { formatIndicatorValue } from '@/features/indicators/format';
import { ConnectivityPanel, DistrictNetworkSchema } from '@/features/connectivity';
import { buildPageMetadata } from '@/lib/seo';
import {
  JsonLd,
  QuickAnswers,
  datasetNode,
  districtFaq,
  districtNodes,
  districtPlaceId,
  faqNodes,
  fetchRankings,
  pageNodes,
  temporalRange,
  type DistrictFacts,
  type PageSeo,
  type Rankings,
} from '@/features/seo';

const DistrictDetailSchema = z.object({
  district: AreaSchema,
  tehsils: z.array(AreaSchema.extend({ villages: z.array(z.string()) })),
});

/**
 * True when the API says there is no such district: 404 for an unknown slug, 400 for one that
 * is not even slug-shaped. Either way the page must answer 404, not a 200 error box that search
 * engines would index as a real, empty district page.
 */
function isMissingDistrict(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.status === 400);
}

/** The title and description people see in search results, built from the district itself. */
function districtSeo(slug: string, district: Area): PageSeo {
  const name = district.name.en;
  const hindiName = district.name.hi ? ` (${district.name.hi})` : '';
  const headquarters = district.headquarters ? ` Headquarters: ${district.headquarters.en}.` : '';
  return {
    title: `${name} District: Weather, Alerts & Data`,
    description: `${name}${hindiName} district, Uttarakhand: today's weather, active alerts, internet speed, population and other public figures, each linked to its source.${headquarters}`,
    path: `/districts/${slug}`,
  };
}

/** The newest quarter's fixed and mobile download speeds, for the district's answers. */
function latestInternet(
  network: z.infer<typeof DistrictNetworkSchema> | null
): DistrictFacts['internet'] {
  const quarterStart = network?.connections
    .map((connection) => connection.quarterStart)
    .sort()
    .at(-1);
  if (network === null || quarterStart === undefined) return null;
  const inQuarter = network.connections.filter((c) => c.quarterStart === quarterStart);
  const provenance = inQuarter.find((c) => c.provenance !== null)?.provenance ?? null;
  return {
    quarterStart,
    fixedMbps: inQuarter.find((c) => c.kind === 'fixed')?.downloadMbps ?? null,
    mobileMbps: inQuarter.find((c) => c.kind === 'mobile')?.downloadMbps ?? null,
    source: provenance === null ? null : { label: provenance.department.en, url: provenance.url },
  };
}

interface DistrictDetailPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateMetadata({ params }: DistrictDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { district } = await apiClient.get(`/areas/districts/${slug}`, DistrictDetailSchema);
    const name = district.name.en;
    return buildPageMetadata({
      ...districtSeo(slug, district),
      path: `/districts/${slug}`,
      keywords: [`${name} district`, `${name} weather`, `${name} population`],
    });
  } catch (err) {
    if (isMissingDistrict(err)) notFound();
    return buildPageMetadata({
      title: 'Uttarakhand District Intelligence',
      description:
        'Explore a source-backed Uttarakhand district dashboard with weather, alerts, connectivity, and public development indicators.',
      path: '/districts',
    });
  }
}

/** Two minutes: this page carries active alerts as well as weather, so it follows the
 *  alerts page's caution more closely than the weather page's hourly cadence. */
export const revalidate = 120;

/**
 * Prerender all 13 districts at build time.
 *
 * Without this the route is rendered on demand for every visit — `revalidate` alone does not
 * make a dynamic segment static, so each district page was paying the full round trip to the
 * API on every navigation. These are the most-visited pages in the product and there are
 * exactly 13 of them, a fixed set that changes only if the state creates a district, so
 * there is no reason to build them per request.
 *
 * Returning an empty list on failure is deliberate: the pages then fall back to on-demand
 * rendering, which is exactly today's behaviour. A build must not fail because the API was
 * briefly unreachable.
 */
export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  try {
    const districts = await apiClient.get(
      '/areas/districts',
      z.array(z.object({ slug: z.string() }))
    );
    return districts.map((district) => ({ slug: district.slug }));
  } catch {
    return [];
  }
}

export default async function DistrictDetailPage({ params }: DistrictDetailPageProps) {
  const { slug } = await params;
  let district = null;
  let alerts = null;
  let indicators = null;
  let weather = null;
  let network = null;
  let districts = null;
  let mapAlerts = null;
  let rankings: Rankings | null = null;
  let error = null;

  try {
    const [
      districtData,
      alertsData,
      indicatorsData,
      weatherData,
      networkData,
      districtFeatures,
      alertFeatures,
      rankingsData,
    ] = await Promise.all([
      apiClient.get(`/areas/districts/${slug}`, DistrictDetailSchema),
      apiClient.get(`/areas/${slug}/alerts`, ActiveAlertsSchema).catch(() => null),
      apiClient.get(`/areas/${slug}/indicators`, AreaIndicatorsSchema).catch(() => null),
      apiClient.get(`/areas/${slug}/weather`, WeatherDataSchema).catch(() => null),
      apiClient.get(`/areas/${slug}/connectivity`, DistrictNetworkSchema).catch(() => null),
      // The map degrades to absent rather than failing the page (geography.md §7).
      fetchDistrictFeatures().catch(() => null),
      fetchAlertFeatures().catch(() => null),
      // Only for "the 4th largest of 13" in the answers; they read fine without it.
      fetchRankings().catch(() => null),
    ]);

    district = districtData;
    alerts = alertsData;
    indicators = indicatorsData;
    weather = weatherData;
    network = networkData;
    districts = districtFeatures;
    mapAlerts = alertFeatures;
    rankings = rankingsData;
  } catch (err) {
    if (isMissingDistrict(err)) notFound();
    error = err instanceof Error ? err.message : 'Failed to load district data';
  }

  if (error || !district) {
    return (
      <DashboardLayout>
        <div className="min-h-screen bg-bg-light px-4 py-5 sm:px-6">
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
            <p className="font-semibold">Unable to load district</p>
            <p className="text-sm mt-1">{error || 'District not found'}</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const districtData = district.district;
  const tehsils = district.tehsils || [];
  const totalVillages = tehsils.reduce((sum, tehsil) => sum + tehsil.villages.length, 0);

  const seo = districtSeo(slug, districtData);
  const faq = districtFaq({
    name: districtData.name,
    division: districtData.division,
    headquarters: districtData.headquarters,
    tehsils: tehsils.map((tehsil) => tehsil.name.en),
    districtCount: rankings?.population.size ?? 0,
    population: rankings?.population.get(slug) ?? null,
    literacy: rankings?.literacy_rate.get(slug) ?? null,
    sexRatio: rankings?.sex_ratio.get(slug) ?? null,
    perCapitaIncome: rankings?.per_capita_income.get(slug) ?? null,
    internet: latestInternet(network),
  });
  // Published figures only: a demo placeholder is shown on the page as one, and is never
  // offered to search engines as data.
  const published = (indicators?.values ?? []).filter(
    (ind) => ind.provenance !== null && ind.provenance.sourceKey !== 'pahad-pulse-demo-data'
  );
  const structuredData = [
    ...pageNodes(seo, [
      { name: 'Districts', path: '/districts' },
      { name: districtData.name.en, path: seo.path },
    ]),
    ...districtNodes({
      slug,
      nameEn: districtData.name.en,
      nameHi: districtData.name.hi,
      headquarters: districtData.headquarters?.en ?? null,
      centroid: districtData.centroid,
      lgdCode: districtData.officialIds.lgd,
    }),
    ...faqNodes(seo.path, faq),
    ...(published.length === 0
      ? []
      : [
          datasetNode({
            path: seo.path,
            name: `${districtData.name.en} district, Uttarakhand: public statistics`,
            description: `Published figures for ${districtData.name.en} district in Uttarakhand, India: ${published
              .slice(0, 6)
              .map((ind) => ind.indicator.label.en.toLowerCase())
              .join(', ')} and more, each dated and linked to the department that published it.`,
            about: districtPlaceId(slug),
            values: published.map((ind) => ({
              name: ind.indicator.label.en,
              value: ind.value,
              unitText: ind.indicator.unit,
              date: ind.vintage,
            })),
            basedOn: published.map((ind) => ind.provenance?.url ?? null),
            temporalCoverage: temporalRange(published.map((ind) => ind.vintage)),
          }),
        ]),
  ];

  return (
    <DashboardLayout>
      <JsonLd nodes={structuredData} />
      <div className="min-h-screen bg-bg-light">
        {/* Header */}
        <div className="bg-bg-dark px-4 py-6 text-text-dark sm:px-6 md:py-8">
          <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl md:text-4xl">
            {districtData.name.en}
          </h1>
          <p className="mt-1.5 text-sm text-text-dark/70 sm:mt-2 sm:text-base">
            {districtData.name.hi}
          </p>
        </div>

        <div className="space-y-5 px-4 py-5 sm:px-6 md:space-y-6 md:py-6">
          {/* Terrain map, focused on this district. Navigation is off here — the user is
              already on the district they would be navigating to. */}
          {districts !== null && (
            <TerrainMap
              districts={districts}
              alerts={mapAlerts}
              focusSlug={slug}
              navigateOnClick={false}
            />
          )}

          {/* The same AlertCard the alerts page uses, rather than a second, plainer
              rendering of the same warnings. One component means a district page can never
              drift into showing a different severity, or dropping the expiry, for an alert
              the alerts page shows in full. */}
          {alerts !== null && alerts.length > 0 && (
            <section aria-labelledby="district-alerts">
              <h2
                id="district-alerts"
                className="mb-3 text-lg font-semibold tracking-tight sm:text-xl"
              >
                {alerts.length} active alert{alerts.length === 1 ? '' : 's'}
              </h2>
              <div className="space-y-3">
                {alerts.map((alert, index) => (
                  <AlertCard key={alert.id} alert={alert} index={index} />
                ))}
              </div>
            </section>
          )}

          {/* Weather. Still `weather && …`: the fetch below catches its own failure, so a
              district with no reading yet renders exactly as it did before this panel
              existed rather than showing a zero. */}
          {weather && <WeatherPanel weather={weather} />}

          {/* Indicators / Statistics.
              Every figure carries its source and the year it describes — that pairing is the
              product's core promise, so it renders next to the number rather than in a
              footnote, and a synthetic value says so plainly. */}
          {indicators && indicators.values.length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-4">
              <h2 className="font-bold text-lg mb-4">Statistics</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {indicators.values.map((ind) => {
                  const isDemo = ind.provenance?.sourceKey === 'pahad-pulse-demo-data';
                  return (
                    <div key={ind.indicator.key} className="border-b border-border pb-3">
                      <p className="text-sm text-text-light/60">{ind.indicator.label.en}</p>
                      <p className="text-xl font-bold">
                        {formatIndicatorValue(
                          ind.value,
                          ind.indicator.unit,
                          ind.indicator.decimals
                        )}
                      </p>
                      <p className="text-xs text-text-light/40 mt-1">
                        {ind.vintage.slice(0, 4)} ·{' '}
                        {isDemo ? (
                          <span className="text-warning">Demo data — no published figure yet</span>
                        ) : (
                          <a
                            href={ind.provenance?.url ?? '#'}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="underline underline-offset-2 hover:text-text-light"
                          >
                            {ind.provenance?.department.en ?? 'Source unknown'}
                          </a>
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Measured internet speed. Rendered even with no measurements: the panel then
              says nobody ran a speed test here, which is a fact about the data rather than
              about the district's connection. */}
          {network !== null && (
            <section aria-labelledby="district-connectivity">
              <h2
                id="district-connectivity"
                className="mb-3 text-lg font-semibold tracking-tight sm:text-xl"
              >
                Connectivity
              </h2>
              <ConnectivityPanel data={network} />
            </section>
          )}

          <QuickAnswers
            id="district-answers"
            title={`${districtData.name.en} district: quick answers`}
            entries={faq}
          />

          {/* Figures the catalogue expects for a district but which nothing published has
              supplied yet. Named rather than left out: a row that simply is not drawn cannot
              be told apart from a page that failed, and a reader who cannot tell learns to
              distrust both. Saying which figures are missing also keeps a district in a
              comparison honestly — it can be compared on what exists and state the rest. */}
          {indicators && indicators.pending.length > 0 && (
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <h2 className="flex items-center gap-2 font-bold text-lg">
                <Clock3
                  className="size-5 text-muted-foreground"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                Still being compiled
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                We have no published figure for {districtData.name.en} on these yet. They will
                appear here as soon as a named government source covers this district.
              </p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {indicators.pending.map((ind) => (
                  <li
                    key={ind.key}
                    className="rounded-full border border-border bg-surface px-3 py-1 text-sm text-text-light"
                  >
                    {ind.label.en}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* The administrative directory and the map are intentionally separate. LGD says
              which villages exist and which sub-district contains them; map geometry can be
              added later without changing or suppressing that official directory. */}
          {tehsils.length > 0 && (
            <div className="bg-surface border border-border rounded-lg p-4">
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 className="font-bold text-lg">Tehsils ({tehsils.length})</h2>
                <p className="text-xs text-text-light/50">
                  {totalVillages.toLocaleString('en-IN')} official villages
                </p>
              </div>

              <div className="space-y-2">
                {tehsils.map((tehsil) => (
                  <details
                    key={tehsil.id}
                    className="group rounded-lg border border-border bg-bg-light/40 open:bg-surface"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-3">
                      <span>
                        <span className="font-semibold">{tehsil.name.en}</span>
                        {tehsil.name.hi ? (
                          <span className="ml-2 text-sm text-text-light/50">{tehsil.name.hi}</span>
                        ) : null}
                      </span>
                      <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-text-light/60">
                        {tehsil.villages.length > 0
                          ? `${tehsil.villages.length} villages`
                          : 'none listed'}
                      </span>
                    </summary>

                    {tehsil.villages.length > 0 ? (
                      <ul className="flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border px-4 py-3 text-sm text-text-light/80">
                        {tehsil.villages.map((village) => (
                          <li key={village}>{village}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="border-t border-border px-4 py-3 text-sm text-text-light/50">
                        No village record is present for this sub-district in the current LGD
                        snapshot.
                      </p>
                    )}
                  </details>
                ))}
              </div>

              <p className="mt-4 text-xs leading-relaxed text-text-light/50">
                Names and administrative relationships come from the Ministry of Panchayati
                Raj&rsquo;s monthly Local Government Directory snapshot (21 April 2026). The
                directory does not provide boundary polygons, so map coverage is handled separately.{' '}
                <Link href="/sources" className="font-medium text-accent hover:underline">
                  Read the source and methodology
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
