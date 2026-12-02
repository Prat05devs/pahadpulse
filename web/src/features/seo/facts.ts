/**
 * Plain answers to the questions people search about Uttarakhand, built from sourced figures.
 *
 * Each question is phrased the way people type it into Google (checked against its
 * autocomplete for India): "uttarakhand population 2026", "how many districts in
 * uttarakhand", "dehradun population in lakhs", "उत्तराखंड जिले की सूची". The answer is a
 * complete sentence that carries its own period and source, so it still reads correctly when
 * a search engine or an assistant quotes it alone.
 *
 * Nothing here is a fixed number. A figure the API does not return drops its question rather
 * than being filled in, because an invented number is worse than a missing one.
 */

export interface FaqSource {
  label: string;
  url: string | null;
}

export interface FaqEntry {
  question: string;
  answer: string;
  /** Set for Hindi entries; English is the page default. */
  lang?: 'hi';
  source?: FaqSource;
}

/** A published figure: what it is, the date it describes, and who published it. */
export interface SourcedValue {
  value: number;
  /** `YYYY-MM-DD`: the date the figure describes. */
  vintage: string;
  source: FaqSource | null;
}

/** A district figure with its position among the 13 (1 = highest). */
export interface RankedValue extends SourcedValue {
  rank: number;
}

export interface DistrictName {
  slug: string;
  en: string;
  /** Empty when the directory publishes no Devanagari form. */
  hi: string;
  division: string | null;
}

const DIVISIONS: Record<string, { en: string; hi: string }> = {
  garhwal: { en: 'Garhwal', hi: 'गढ़वाल' },
  kumaon: { en: 'Kumaon', hi: 'कुमाऊँ' },
};

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_HI = [
  'जनवरी',
  'फ़रवरी',
  'मार्च',
  'अप्रैल',
  'मई',
  'जून',
  'जुलाई',
  'अगस्त',
  'सितंबर',
  'अक्टूबर',
  'नवंबर',
  'दिसंबर',
];

export function formatCount(value: number): string {
  return value.toLocaleString('en-IN');
}

export function formatDecimal(value: number, decimals: number): string {
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** 11993000 → "1.20 crore": how Indian readers, and their searches, state a population. */
export function inCrore(value: number): string {
  return `${formatDecimal(value / 1e7, 2)} crore`;
}

/** 1696694 → "16.97 lakh". */
export function inLakh(value: number): string {
  return `${formatDecimal(value / 1e5, 2)} lakh`;
}

export function yearOf(vintage: string): string {
  return vintage.slice(0, 4);
}

/** "2026-03-01" → "March 2026" (or "मार्च 2026"). */
export function monthYear(vintage: string, lang: 'en' | 'hi' = 'en'): string {
  const month = Number(vintage.slice(5, 7)) - 1;
  const names = lang === 'hi' ? MONTHS_HI : MONTHS_EN;
  return `${names[month] ?? ''} ${yearOf(vintage)}`.trim();
}

/** "2026-04-21" → "21 April 2026". */
export function fullDate(vintage: string): string {
  return `${Number(vintage.slice(8, 10))} ${monthYear(vintage)}`;
}

/**
 * The financial year a figure ending on 31 March describes: "2026-03-31" → "2025-26".
 * Any other date is a calendar figure and gives its year.
 */
export function fiscalYear(vintage: string): string {
  if (!vintage.endsWith('-03-31')) return yearOf(vintage);
  const end = Number(yearOf(vintage));
  return `${end - 1}-${String(end).slice(2)}`;
}

/** A school-year figure dated within it: "2024-09-30" → "2024-25". */
export function academicYear(vintage: string): string {
  const start = Number(yearOf(vintage));
  return `${start}-${String(start + 1).slice(2)}`;
}

/** "July to September 2026" for the quarter starting on `quarterStart`. */
export function quarterSpan(quarterStart: string): string {
  const first = Number(quarterStart.slice(5, 7)) - 1;
  return `${MONTHS_EN[first]} to ${MONTHS_EN[first + 2]} ${yearOf(quarterStart)}`;
}

export function ordinal(rank: number): string {
  const tens = rank % 100;
  if (tens >= 11 && tens <= 13) return `${rank}th`;
  const suffix = ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[rank % 10] ?? 'th';
  return `${rank}${suffix}`;
}

const OPPOSITE = { largest: 'smallest', highest: 'lowest' } as const;

/** "the largest" for first, "the smallest" for last, "the 4th largest" in between. */
function position(rank: number, total: number, word: keyof typeof OPPOSITE): string {
  if (rank === 1) return `the ${word}`;
  if (rank === total) return `the ${OPPOSITE[word]}`;
  return `the ${ordinal(rank)} ${word}`;
}

function listEn(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function listHi(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} और ${names[names.length - 1]}`;
}

function hindiName(district: DistrictName): string {
  return district.hi || district.en;
}

function sourceOf(value: SourcedValue): { source: FaqSource } | Record<string, never> {
  return value.source ? { source: value.source } : {};
}

/** The districts of each division, alphabetical. Null when any district has no division. */
export function byDivision(
  districts: DistrictName[]
): Array<{ key: string; en: string; hi: string; districts: DistrictName[] }> | null {
  if (districts.length === 0 || districts.some((d) => !d.division || !DIVISIONS[d.division])) {
    return null;
  }
  return Object.entries(DIVISIONS)
    .map(([key, names]) => ({
      key,
      ...names,
      districts: districts
        .filter((district) => district.division === key)
        .sort((a, b) => a.en.localeCompare(b.en)),
    }))
    .filter((division) => division.districts.length > 0);
}

export function divisionName(key: string | null, lang: 'en' | 'hi' = 'en'): string | null {
  if (key === null) return null;
  return DIVISIONS[key]?.[lang] ?? null;
}

function districtCountEntries(districts: DistrictName[]): FaqEntry[] {
  if (districts.length === 0) return [];
  const divisions = byDivision(districts);
  const split =
    divisions === null
      ? ''
      : `: ${listEn(
          divisions.map(
            (division) =>
              `${division.districts.length} in the ${division.en} division (${listEn(
                division.districts.map((d) => d.en)
              )})`
          )
        )}`;
  const splitHi =
    divisions === null
      ? ''
      : `: ${listHi(
          divisions.map(
            (division) =>
              `${division.hi} मंडल में ${division.districts.length} (${listHi(
                division.districts.map(hindiName)
              )})`
          )
        )}`;
  return [
    {
      question: 'How many districts are there in Uttarakhand?',
      answer: `Uttarakhand has ${districts.length} districts${split}.`,
    },
    {
      question: 'उत्तराखंड में कितने जिले हैं?',
      answer: `उत्तराखंड में ${districts.length} जिले हैं${splitHi}।`,
      lang: 'hi',
    },
  ];
}

export interface StateFacts {
  populationProjection: SourcedValue | null;
  censusPopulation: SourcedValue | null;
  literacySurvey: SourcedValue | null;
  censusLiteracy: SourcedValue | null;
  perCapitaIncome: SourcedValue | null;
  areaSqKm: SourcedValue | null;
  forestCoverPct: SourcedValue | null;
  villages: SourcedValue | null;
  censusVillages: SourcedValue | null;
  schools: SourcedValue | null;
  districts: DistrictName[];
}

/** The state questions for the home page: population, districts, literacy, income, land. */
export function stateFaq(facts: StateFacts): FaqEntry[] {
  const entries: FaqEntry[] = [];
  const hindi: FaqEntry[] = [];
  const { populationProjection: projection, censusPopulation: census } = facts;

  if (projection) {
    const censusLine = census
      ? ` Census 2011, the last count, recorded ${formatCount(census.value)} people.`
      : '';
    entries.push({
      question: `What is the population of Uttarakhand in ${yearOf(projection.vintage)}?`,
      answer: `About ${inCrore(projection.value)} (${formatCount(projection.value)}) people: the official projection for ${monthYear(projection.vintage)}, made from Census 2011 rather than a new count.${censusLine}`,
      ...sourceOf(projection),
    });
    hindi.push({
      question: 'उत्तराखंड की जनसंख्या कितनी है?',
      answer: `${monthYear(projection.vintage, 'hi')} के आधिकारिक अनुमान के अनुसार लगभग ${formatDecimal(projection.value / 1e7, 2)} करोड़ (${formatCount(projection.value)})।${census ? ` 2011 की जनगणना में ${formatCount(census.value)} लोग गिने गए थे।` : ''}`,
      lang: 'hi',
      ...sourceOf(projection),
    });
  } else if (census) {
    entries.push({
      question: 'What is the population of Uttarakhand?',
      answer: `Census 2011 counted ${formatCount(census.value)} people (${inCrore(census.value)}).`,
      ...sourceOf(census),
    });
  }

  const [districtsEn, districtsHi] = districtCountEntries(facts.districts);
  if (districtsEn) entries.push(districtsEn);
  if (districtsHi) hindi.push(districtsHi);

  const { literacySurvey: survey, censusLiteracy } = facts;
  if (survey) {
    const censusLine = censusLiteracy
      ? ` Census 2011 put it at ${formatDecimal(censusLiteracy.value, 2)}%.`
      : '';
    entries.push({
      question: 'What is the literacy rate of Uttarakhand?',
      answer: `${formatDecimal(survey.value, 1)}% in ${yearOf(survey.vintage)} for people aged 7 and above, from the Periodic Labour Force Survey (PLFS), a sample survey.${censusLine}`,
      ...sourceOf(survey),
    });
    hindi.push({
      question: 'उत्तराखंड की साक्षरता दर क्या है?',
      answer: `PLFS ${yearOf(survey.vintage)} के अनुसार ${formatDecimal(survey.value, 1)}% (7 वर्ष और उससे अधिक आयु के लोग)।${censusLiteracy ? ` 2011 की जनगणना में यह ${formatDecimal(censusLiteracy.value, 2)}% थी।` : ''}`,
      lang: 'hi',
      ...sourceOf(survey),
    });
  } else if (censusLiteracy) {
    entries.push({
      question: 'What is the literacy rate of Uttarakhand?',
      answer: `${formatDecimal(censusLiteracy.value, 2)}% at Census 2011.`,
      ...sourceOf(censusLiteracy),
    });
  }

  const income = facts.perCapitaIncome;
  if (income) {
    entries.push({
      question: 'What is the per capita income of Uttarakhand?',
      answer: `₹${formatCount(income.value)} in ${fiscalYear(income.vintage)}: per-capita net state domestic product at current prices. The figure for the latest year is an advance estimate.`,
      ...sourceOf(income),
    });
    hindi.push({
      question: 'उत्तराखंड की प्रति व्यक्ति आय कितनी है?',
      answer: `${fiscalYear(income.vintage)} में ₹${formatCount(income.value)} (वर्तमान मूल्यों पर प्रति व्यक्ति शुद्ध राज्य घरेलू उत्पाद; नवीनतम वर्ष का आँकड़ा अग्रिम अनुमान है)।`,
      lang: 'hi',
      ...sourceOf(income),
    });
  }

  const area = facts.areaSqKm;
  if (area) {
    const density = census
      ? ` With the Census 2011 population that is about ${formatCount(Math.round(census.value / area.value))} people per square kilometre.`
      : '';
    entries.push({
      question: 'What is the area of Uttarakhand?',
      answer: `${formatCount(area.value)} square kilometres.${density}`,
      ...sourceOf(area),
    });
  }

  const forest = facts.forestCoverPct;
  if (forest) {
    entries.push({
      question: 'How much of Uttarakhand is forest?',
      answer: `${formatDecimal(forest.value, 2)}% of its geographical area is forest cover, according to the India State of Forest Report ${yearOf(forest.vintage)}.`,
      ...sourceOf(forest),
    });
  }

  const { villages, censusVillages } = facts;
  if (villages) {
    entries.push({
      question: 'How many villages are there in Uttarakhand?',
      answer: `${formatCount(villages.value)} villages are listed in the Local Government Directory as of ${fullDate(villages.vintage)}.${censusVillages ? ` Census 2011 counted ${formatCount(censusVillages.value)}.` : ''}`,
      ...sourceOf(villages),
    });
  }

  const schools = facts.schools;
  if (schools) {
    entries.push({
      question: 'How many schools are there in Uttarakhand?',
      answer: `${formatCount(schools.value)} schools under every management in ${academicYear(schools.vintage)}, according to UDISE+.`,
      ...sourceOf(schools),
    });
  }

  return [...entries, ...hindi];
}

/** One row of the district table. */
export interface DistrictRow extends DistrictName {
  headquarters: string | null;
  population: RankedValue | null;
  literacy: RankedValue | null;
  sexRatio: RankedValue | null;
  perCapitaIncome: RankedValue | null;
}

function ranked<K extends 'population' | 'literacy' | 'perCapitaIncome'>(
  rows: DistrictRow[],
  key: K
): Array<DistrictRow & Record<K, RankedValue>> {
  return rows
    .filter((row): row is DistrictRow & Record<K, RankedValue> => row[key] !== null)
    .sort((a, b) => a[key].rank - b[key].rank);
}

/** The questions for the district list: how many, which, largest, smallest, richest. */
export function districtListFaq(rows: DistrictRow[]): FaqEntry[] {
  const entries: FaqEntry[] = [];
  const hindi: FaqEntry[] = [];
  const [countEn, countHi] = districtCountEntries(rows);
  if (countEn) entries.push(countEn);

  for (const division of byDivision(rows) ?? []) {
    entries.push({
      question: `Which districts are in the ${division.en} division?`,
      answer: `The ${division.districts.length} districts of ${division.en} are ${listEn(division.districts.map((d) => d.en))}.`,
    });
  }

  const byPopulation = ranked(rows, 'population');
  const largest = byPopulation[0];
  const smallest = byPopulation[byPopulation.length - 1];
  if (largest && smallest && byPopulation.length > 2) {
    const next = byPopulation.slice(1, 3).map((row) => row.en);
    entries.push({
      question: 'Which is the largest district of Uttarakhand by population?',
      answer: `${largest.en}, with ${formatCount(largest.population.value)} people (${inLakh(largest.population.value)}) at Census ${yearOf(largest.population.vintage)}, followed by ${listEn(next)}.`,
      ...sourceOf(largest.population),
    });
    entries.push({
      question: 'Which is the smallest district of Uttarakhand by population?',
      answer: `${smallest.en}, with ${formatCount(smallest.population.value)} people (${inLakh(smallest.population.value)}) at Census ${yearOf(smallest.population.vintage)}.`,
      ...sourceOf(smallest.population),
    });
  }

  const byLiteracy = ranked(rows, 'literacy');
  const mostLiterate = byLiteracy[0];
  const leastLiterate = byLiteracy[byLiteracy.length - 1];
  const secondLiterate = byLiteracy[1];
  if (mostLiterate && leastLiterate && secondLiterate) {
    entries.push({
      question: 'Which district of Uttarakhand has the highest literacy rate?',
      answer: `${mostLiterate.en} (${formatDecimal(mostLiterate.literacy.value, 2)}%), then ${secondLiterate.en} (${formatDecimal(secondLiterate.literacy.value, 2)}%), at Census ${yearOf(mostLiterate.literacy.vintage)}. The lowest is ${leastLiterate.en} (${formatDecimal(leastLiterate.literacy.value, 2)}%).`,
      ...sourceOf(mostLiterate.literacy),
    });
  }

  const byIncome = ranked(rows, 'perCapitaIncome');
  const richest = byIncome[0];
  const second = byIncome[1];
  const poorest = byIncome[byIncome.length - 1];
  if (richest && second && poorest) {
    entries.push({
      question: 'Which district of Uttarakhand has the highest per capita income?',
      answer: `${richest.en} (₹${formatCount(richest.perCapitaIncome.value)}), then ${second.en} (₹${formatCount(second.perCapitaIncome.value)}), in ${fiscalYear(richest.perCapitaIncome.vintage)} at current prices. The lowest is ${poorest.en} (₹${formatCount(poorest.perCapitaIncome.value)}).`,
      ...sourceOf(richest.perCapitaIncome),
    });
  }

  if (countHi) hindi.push(countHi);
  const divisions = byDivision(rows);
  if (divisions !== null) {
    hindi.push({
      question: 'उत्तराखंड के जिलों के नाम क्या हैं?',
      answer: `${divisions
        .map((division) => `${division.hi} मंडल: ${listHi(division.districts.map(hindiName))}`)
        .join('। ')}।`,
      lang: 'hi',
    });
  }

  return [...entries, ...hindi];
}

export interface DistrictFacts {
  name: { en: string; hi: string };
  division: string | null;
  headquarters: { en: string; hi: string } | null;
  tehsils: string[];
  districtCount: number;
  population: RankedValue | null;
  literacy: RankedValue | null;
  sexRatio: SourcedValue | null;
  perCapitaIncome: RankedValue | null;
  internet: {
    quarterStart: string;
    fixedMbps: number | null;
    mobileMbps: number | null;
    source: FaqSource | null;
  } | null;
}

/** The questions for one district page. */
export function districtFaq(facts: DistrictFacts): FaqEntry[] {
  const { name, population, literacy, sexRatio, perCapitaIncome: income, internet } = facts;
  const of = `of Uttarakhand's ${facts.districtCount} districts`;
  const entries: FaqEntry[] = [];
  const hindi: FaqEntry[] = [];
  const nameHi = name.hi || name.en;

  if (population) {
    const women = sexRatio
      ? ` There are ${formatCount(sexRatio.value)} women for every 1,000 men.`
      : '';
    entries.push({
      question: `What is the population of ${name.en} district?`,
      answer: `${formatCount(population.value)} people (${inLakh(population.value)}) at Census ${yearOf(population.vintage)}, ${position(population.rank, facts.districtCount, 'largest')} ${of}.${women}`,
      ...sourceOf(population),
    });
    hindi.push({
      question: `${nameHi} की जनसंख्या कितनी है?`,
      answer: `2011 की जनगणना के अनुसार ${formatCount(population.value)} (${formatDecimal(population.value / 1e5, 2)} लाख)।`,
      lang: 'hi',
      ...sourceOf(population),
    });
  }

  const division = divisionName(facts.division);
  if (division) {
    const hq = facts.headquarters ? `, and its headquarters is ${facts.headquarters.en}` : '';
    const tehsils =
      facts.tehsils.length > 0
        ? ` It has ${facts.tehsils.length} tehsils: ${listEn(facts.tehsils.map((tehsil) => tehsil.replace(/\*+$/, '')))}.`
        : '';
    entries.push({
      question: `Where is ${name.en} district?`,
      answer: `${name.en} is in the ${division} division of Uttarakhand${hq}.${tehsils}`,
    });
    const hqHi = facts.headquarters
      ? `; इसका मुख्यालय ${facts.headquarters.hi || facts.headquarters.en} है`
      : '';
    hindi.push({
      question: `${nameHi} कहाँ है?`,
      answer: `${nameHi} उत्तराखंड के ${divisionName(facts.division, 'hi')} मंडल में है${hqHi}।`,
      lang: 'hi',
    });
  }

  if (literacy) {
    entries.push({
      question: `What is the literacy rate of ${name.en} district?`,
      answer: `${formatDecimal(literacy.value, 2)}% at Census ${yearOf(literacy.vintage)}, ${position(literacy.rank, facts.districtCount, 'highest')} ${of}.`,
      ...sourceOf(literacy),
    });
  }

  if (income) {
    entries.push({
      question: `What is the per capita income of ${name.en} district?`,
      answer: `₹${formatCount(income.value)} in ${fiscalYear(income.vintage)} at current prices, ${position(income.rank, facts.districtCount, 'highest')} ${of}.`,
      ...sourceOf(income),
    });
  }

  if (internet && (internet.fixedMbps !== null || internet.mobileMbps !== null)) {
    const speeds = [
      internet.fixedMbps !== null ? `${internet.fixedMbps} Mbps on fixed broadband` : null,
      internet.mobileMbps !== null ? `${internet.mobileMbps} Mbps on mobile` : null,
    ].filter((speed): speed is string => speed !== null);
    entries.push({
      question: `What is the internet speed in ${name.en}?`,
      answer: `Average download speed in speed tests run in ${name.en} from ${quarterSpan(internet.quarterStart)}: ${listEn(speeds)}.`,
      ...(internet.source ? { source: internet.source } : {}),
    });
  }

  return [...entries, ...hindi];
}

export interface SpeedSpread {
  kind: 'fixed' | 'mobile';
  fastest: { name: string; downloadMbps: number };
  slowest: { name: string; downloadMbps: number };
  stateAverageMbps: number;
}

/** The questions for the internet-speed page. */
export function connectivityFaq(
  quarterStart: string,
  spread: SpeedSpread[],
  source: FaqSource | null
): FaqEntry[] {
  const fixed = spread.find((entry) => entry.kind === 'fixed');
  const mobile = spread.find((entry) => entry.kind === 'mobile');
  if (!fixed && !mobile) return [];
  const withSource = source ? { source } : {};
  const period = quarterSpan(quarterStart);
  const average = [
    mobile ? `${mobile.stateAverageMbps} Mbps on mobile` : null,
    fixed ? `${fixed.stateAverageMbps} Mbps on fixed broadband` : null,
  ].filter((part): part is string => part !== null);
  const extreme = (pick: 'fastest' | 'slowest') =>
    [
      fixed ? `on fixed broadband, ${fixed[pick].name} (${fixed[pick].downloadMbps} Mbps)` : null,
      mobile ? `on mobile, ${mobile[pick].name} (${mobile[pick].downloadMbps} Mbps)` : null,
    ].filter((part): part is string => part !== null);
  const sentence = (parts: string[]) => {
    const text = parts.join('; ');
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  };

  return [
    {
      question: 'What is the average internet speed in Uttarakhand?',
      answer: `The average download speed is ${listEn(average)}, from speed tests run from ${period}.`,
      ...withSource,
    },
    {
      question: 'Which district in Uttarakhand has the fastest internet?',
      answer: `${sentence(extreme('fastest'))}, measured from ${period}.`,
      ...withSource,
    },
    {
      question: 'Which district in Uttarakhand has the slowest internet?',
      answer: `${sentence(extreme('slowest'))}, measured from ${period}.`,
      ...withSource,
    },
  ];
}

/** Budget amounts are published in thousands of rupees: 1117032100 → "₹1,11,703.21 crore". */
export function croreFromThousands(thousands: number): string {
  return `₹${formatDecimal(thousands / 10_000, 2)} crore`;
}

/**
 * 1117032100 thousand → " (about ₹1.12 lakh crore)", the way budget headlines state it.
 * Empty below one lakh crore, where "₹0.40 lakh crore" would read worse than the crore figure.
 */
function aboutLakhCrore(thousands: number, lang: 'en' | 'hi' = 'en'): string {
  if (thousands < 1_000_000_000) return '';
  const amount = formatDecimal(thousands / 1_000_000_000, 2);
  return lang === 'hi' ? ` (लगभग ₹${amount} लाख करोड़)` : ` (about ₹${amount} lakh crore)`;
}

export interface BudgetFacts {
  fiscalYear: string;
  /** All amounts in thousands of rupees, as the state publishes them. */
  totalExpenditure: number;
  revenueExpenditure: number;
  capitalExpenditure: number;
  totalReceipts: number;
  /** The official Budget at a Glance PDF for this year. */
  document: FaqSource | null;
  previous: { fiscalYear: string; totalExpenditure: number } | null;
  /** Demand-wise allocations, largest first; empty for years published without them. */
  departments: Array<{ name: string; total: number; share: number }>;
}

/** The questions people search about one year's state budget. */
export function budgetFaq(facts: BudgetFacts): FaqEntry[] {
  const fy = facts.fiscalYear;
  const withSource = facts.document ? { source: facts.document } : {};
  const entries: FaqEntry[] = [
    {
      question: `What is the budget of Uttarakhand for ${fy}?`,
      answer: `${croreFromThousands(facts.totalExpenditure)}${aboutLakhCrore(facts.totalExpenditure)} in total expenditure, as estimated in the ${fy} budget: ${croreFromThousands(facts.revenueExpenditure)} on the revenue account and ${croreFromThousands(facts.capitalExpenditure)} on the capital account. Total receipts are estimated at ${croreFromThousands(facts.totalReceipts)}.`,
      ...withSource,
    },
  ];

  const previous = facts.previous;
  if (previous && previous.totalExpenditure > 0) {
    const change =
      ((facts.totalExpenditure - previous.totalExpenditure) / previous.totalExpenditure) * 100;
    entries.push({
      question: `How does Uttarakhand's ${fy} budget compare with ${previous.fiscalYear}?`,
      answer: `At ${croreFromThousands(facts.totalExpenditure)} it is ${change >= 0 ? 'up' : 'down'} ${formatDecimal(Math.abs(change), 1)}% from ${croreFromThousands(previous.totalExpenditure)} in ${previous.fiscalYear}. Both are budget estimates, not actual spending.`,
      ...withSource,
    });
  }

  const allocation = (department: { name: string; total: number; share: number }) =>
    `${department.name} (${croreFromThousands(department.total)}, ${formatDecimal(department.share, 2)}%)`;
  const top = facts.departments.slice(0, 3);
  if (top.length === 3) {
    entries.push({
      question: `Which departments get the most in Uttarakhand's ${fy} budget?`,
      answer: `${listEn(top.map(allocation))}, as shares of the total of all ${facts.departments.length} demands for grants. These are planned provisions, not actual spending.`,
      ...withSource,
    });
  }

  for (const [topic, pattern] of [
    ['education', /education/i],
    ['health', /health|medical/i],
  ] as const) {
    const department = facts.departments.find((entry) => pattern.test(entry.name));
    if (department) {
      entries.push({
        question: `How much is allocated to ${topic} in Uttarakhand's ${fy} budget?`,
        answer: `${croreFromThousands(department.total)} under ${department.name}, ${formatDecimal(department.share, 2)}% of the total of all demands for grants.`,
        ...withSource,
      });
    }
  }

  if (facts.document) {
    entries.push({
      question: `Where is the official Uttarakhand budget ${fy} PDF?`,
      answer: `The figures here come from the ${fy} "Budget at a Glance" document published by the Budget Directorate of Uttarakhand's Finance Department. The source link opens the official PDF.`,
      source: facts.document,
    });
  }

  entries.push({
    question: `उत्तराखंड का बजट ${fy} कितना है?`,
    answer: `${fy} के बजट अनुमान में कुल व्यय ₹${formatDecimal(facts.totalExpenditure / 10_000, 2)} करोड़${aboutLakhCrore(facts.totalExpenditure, 'hi')} है: राजस्व खाते पर ₹${formatDecimal(facts.revenueExpenditure / 10_000, 2)} करोड़ और पूंजी खाते पर ₹${formatDecimal(facts.capitalExpenditure / 10_000, 2)} करोड़।`,
    lang: 'hi',
    ...withSource,
  });

  return entries;
}
