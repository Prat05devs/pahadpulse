import { z } from 'zod';
import { apiClient } from '@/lib/api';
import { DistrictSummarySchema } from '@/features/dashboard/schemas';
import { AreaIndicatorsSchema, ProvenanceSchema } from '@/features/indicators/schemas';
import type { MeasuredValue } from './structured-data';
import type { DistrictRow, FaqSource, RankedValue, SourcedValue, StateFacts } from './facts';

type Provenance = z.infer<typeof ProvenanceSchema>;

function sourceFrom(provenance: Provenance): FaqSource | null {
  if (provenance === null) return null;
  return { label: provenance.department.en, url: provenance.url };
}

/** Every district's latest value for one indicator, ranked, with its source. */
const RankingSchema = z.object({
  vintage: z.string(),
  entries: z.array(
    z.object({
      rank: z.number(),
      value: z.number(),
      vintage: z.string(),
      area: z.object({ slug: z.string() }),
      provenance: ProvenanceSchema,
    })
  ),
});

/** The four district figures searched most: size, literacy, gender balance, income. */
export const RANKED_KEYS = [
  'population',
  'literacy_rate',
  'sex_ratio',
  'per_capita_income',
] as const;
export type RankedKey = (typeof RANKED_KEYS)[number];

export type Rankings = Record<RankedKey, Map<string, RankedValue>>;

/**
 * The rankings for the district table and the district pages' "nth largest" answers.
 *
 * Each ranking degrades to empty on its own: a missing income ranking drops the income column
 * and answers, not the page.
 */
export async function fetchRankings(): Promise<Rankings> {
  const results = await Promise.all(
    RANKED_KEYS.map((key) =>
      apiClient.get(`/indicators/${key}/ranking`, RankingSchema).catch(() => null)
    )
  );
  const toMap = (ranking: z.infer<typeof RankingSchema> | null) =>
    new Map(
      (ranking?.entries ?? []).map((entry) => [
        entry.area.slug,
        {
          value: entry.value,
          vintage: entry.vintage,
          rank: entry.rank,
          source: sourceFrom(entry.provenance),
        },
      ])
    );
  return {
    population: toMap(results[0] ?? null),
    literacy_rate: toMap(results[1] ?? null),
    sex_ratio: toMap(results[2] ?? null),
    per_capita_income: toMap(results[3] ?? null),
  };
}

/** The 13 districts with their names, division, headquarters and ranked figures. */
export async function fetchDistrictRows(): Promise<DistrictRow[]> {
  const [areas, rankings] = await Promise.all([
    apiClient.get('/areas/districts', z.array(DistrictSummarySchema)),
    fetchRankings(),
  ]);
  return areas.map((area) => ({
    slug: area.slug,
    en: area.name.en,
    hi: area.name.hi,
    division: area.division,
    headquarters: area.headquarters?.en ?? null,
    population: rankings.population.get(area.slug) ?? null,
    literacy: rankings.literacy_rate.get(area.slug) ?? null,
    sexRatio: rankings.sex_ratio.get(area.slug) ?? null,
    perCapitaIncome: rankings.per_capita_income.get(area.slug) ?? null,
  }));
}

const STATE_FIGURES: Record<Exclude<keyof StateFacts, 'districts'>, string> = {
  populationProjection: 'state_population_projection',
  censusPopulation: 'state_population',
  literacySurvey: 'state_literacy_plfs',
  censusLiteracy: 'state_literacy_rate',
  perCapitaIncome: 'state_per_capita_income',
  areaSqKm: 'state_area_sq_km',
  forestCoverPct: 'state_forest_cover_pct',
  villages: 'state_administrative_villages',
  censusVillages: 'state_villages',
  schools: 'state_schools_count',
};

export interface StateFactsResult {
  facts: StateFacts;
  /** The same figures for the page's Dataset markup. */
  measured: MeasuredValue[];
  basedOn: Array<string | null>;
}

/** The state figures behind the home page's answers, each with its source and date. */
export async function fetchStateFacts(): Promise<StateFactsResult> {
  const [indicators, areas] = await Promise.all([
    apiClient.get('/areas/uttarakhand/indicators', AreaIndicatorsSchema),
    apiClient.get('/areas/districts', z.array(DistrictSummarySchema)),
  ]);
  const byKey = new Map(indicators.values.map((entry) => [entry.indicator.key, entry]));

  const measured: MeasuredValue[] = [];
  const basedOn: Array<string | null> = [];
  const pick = (key: string): SourcedValue | null => {
    const entry = byKey.get(key);
    if (entry === undefined) return null;
    measured.push({
      name: entry.indicator.label.en,
      value: entry.value,
      unitText: entry.indicator.unit,
      date: entry.vintage,
    });
    basedOn.push(entry.provenance?.url ?? null);
    return { value: entry.value, vintage: entry.vintage, source: sourceFrom(entry.provenance) };
  };

  const figures = Object.fromEntries(
    Object.entries(STATE_FIGURES).map(([field, key]) => [field, pick(key)])
  ) as Omit<StateFacts, 'districts'>;

  return {
    facts: {
      ...figures,
      districts: areas.map((area) => ({
        slug: area.slug,
        en: area.name.en,
        hi: area.name.hi,
        division: area.division,
      })),
    },
    measured,
    basedOn,
  };
}
