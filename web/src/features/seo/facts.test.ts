import { describe, expect, it } from 'vitest';
import {
  academicYear,
  budgetFaq,
  connectivityFaq,
  districtFaq,
  districtListFaq,
  fiscalYear,
  inCrore,
  inLakh,
  ordinal,
  quarterSpan,
  stateFaq,
  type DistrictFacts,
  type DistrictRow,
  type StateFacts,
} from './facts';

const CENSUS = { label: 'Census of India', url: 'https://censusindia.gov.in' };
const DES = { label: 'Directorate of Economics & Statistics', url: 'https://des.uk.gov.in' };

const figure = (value: number, vintage: string, source = CENSUS) => ({ value, vintage, source });
const ranked = (value: number, vintage: string, rank: number, source = CENSUS) => ({
  ...figure(value, vintage, source),
  rank,
});

const GARHWAL = [
  'Chamoli',
  'Dehradun',
  'Haridwar',
  'Pauri Garhwal',
  'Rudraprayag',
  'Tehri Garhwal',
  'Uttarkashi',
];
const KUMAON = ['Almora', 'Bageshwar', 'Champawat', 'Nainital', 'Pithoragarh', 'Udham Singh Nagar'];
const DISTRICTS = [
  ...GARHWAL.map((en) => ({ slug: en.toLowerCase(), en, hi: '', division: 'garhwal' })),
  ...KUMAON.map((en) => ({ slug: en.toLowerCase(), en, hi: '', division: 'kumaon' })),
];

const STATE: StateFacts = {
  populationProjection: figure(11993000, '2026-03-01'),
  censusPopulation: figure(10086292, '2011-03-01'),
  literacySurvey: figure(84.6, '2025-12-31'),
  censusLiteracy: figure(78.82, '2011-03-01'),
  perCapitaIncome: figure(273921, '2026-03-31', DES),
  areaSqKm: figure(53483, '2025-02-18'),
  forestCoverPct: figure(45.44, '2023-01-01'),
  villages: figure(17343, '2026-04-21'),
  censusVillages: figure(16793, '2011-03-01'),
  schools: figure(22452, '2024-09-30'),
  districts: DISTRICTS,
};

const answerTo = (entries: Array<{ question: string; answer: string }>, start: string) =>
  entries.find((entry) => entry.question.startsWith(start))?.answer;

describe('period helpers', () => {
  it('names the period a figure describes the way it is searched', () => {
    expect(fiscalYear('2026-03-31')).toBe('2025-26');
    expect(fiscalYear('2023-01-01')).toBe('2023');
    expect(academicYear('2024-09-30')).toBe('2024-25');
    expect(quarterSpan('2026-07-01')).toBe('July to September 2026');
    expect(inCrore(11993000)).toBe('1.20 crore');
    expect(inLakh(1696694)).toBe('16.97 lakh');
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
    ]);
  });
});

describe('stateFaq', () => {
  const entries = stateFaq(STATE);

  it('answers the 2026 population with the projection, and says it is one', () => {
    const answer = answerTo(entries, 'What is the population of Uttarakhand in 2026?');

    expect(answer).toContain('1.20 crore (1,19,93,000)');
    expect(answer).toContain('projection for March 2026');
    expect(answer).toContain('Census 2011, the last count, recorded 1,00,86,292');
  });

  it('counts the districts in each division and names them', () => {
    expect(answerTo(entries, 'How many districts')).toBe(
      'Uttarakhand has 13 districts: 7 in the Garhwal division (Chamoli, Dehradun, Haridwar, Pauri Garhwal, Rudraprayag, Tehri Garhwal and Uttarkashi) and 6 in the Kumaon division (Almora, Bageshwar, Champawat, Nainital, Pithoragarh and Udham Singh Nagar).'
    );
  });

  it('dates every other figure and keeps its source', () => {
    expect(answerTo(entries, 'What is the literacy rate')).toContain('84.6% in 2025');
    expect(answerTo(entries, 'What is the per capita income')).toContain('₹2,73,921 in 2025-26');
    expect(answerTo(entries, 'What is the area')).toContain(
      'about 189 people per square kilometre'
    );
    expect(answerTo(entries, 'How many schools')).toContain(
      '22,452 schools under every management in 2024-25'
    );
    expect(entries.find((e) => e.question.includes('per capita'))?.source).toEqual(DES);
  });

  it('asks the main questions in Hindi too', () => {
    const hindi = entries.filter((entry) => entry.lang === 'hi');

    expect(hindi.map((entry) => entry.question)).toEqual([
      'उत्तराखंड की जनसंख्या कितनी है?',
      'उत्तराखंड में कितने जिले हैं?',
      'उत्तराखंड की साक्षरता दर क्या है?',
      'उत्तराखंड की प्रति व्यक्ति आय कितनी है?',
    ]);
  });

  it('drops a question whose figure is missing instead of inventing one', () => {
    const sparse = stateFaq({ ...STATE, perCapitaIncome: null, schools: null, districts: [] });

    expect(sparse.some((e) => e.question.includes('per capita'))).toBe(false);
    expect(sparse.some((e) => e.question.includes('schools'))).toBe(false);
    expect(sparse.some((e) => e.question.includes('districts'))).toBe(false);
  });
});

describe('districtListFaq', () => {
  const rows: DistrictRow[] = DISTRICTS.map((district, index) => ({
    ...district,
    headquarters: null,
    population: ranked(1_000_000 - index * 50_000, '2011-03-01', index + 1),
    literacy: ranked(85 - index, '2011-03-01', index + 1),
    sexRatio: null,
    perCapitaIncome: ranked(300_000 - index * 10_000, '2022-03-31', index + 1, DES),
  }));
  const entries = districtListFaq(rows);

  it('names the largest and smallest districts by population', () => {
    expect(answerTo(entries, 'Which is the largest district')).toBe(
      'Chamoli, with 10,00,000 people (10.00 lakh) at Census 2011, followed by Dehradun and Haridwar.'
    );
    expect(answerTo(entries, 'Which is the smallest district')).toContain('Udham Singh Nagar');
  });

  it('lists each division', () => {
    expect(answerTo(entries, 'Which districts are in the Kumaon division?')).toBe(
      'The 6 districts of Kumaon are Almora, Bageshwar, Champawat, Nainital, Pithoragarh and Udham Singh Nagar.'
    );
  });

  it('gives income with its financial year', () => {
    expect(
      answerTo(entries, 'Which district of Uttarakhand has the highest per capita income?')
    ).toContain('in 2021-22 at current prices');
  });
});

describe('districtFaq', () => {
  const facts: DistrictFacts = {
    name: { en: 'Chamoli', hi: 'चमोली' },
    division: 'garhwal',
    headquarters: { en: 'Gopeshwar', hi: 'गोपेश्वर' },
    tehsils: ['Chamoli', 'Joshimath'],
    districtCount: 13,
    population: ranked(391605, '2011-03-01', 10),
    literacy: ranked(82.65, '2011-03-01', 4),
    sexRatio: figure(1019, '2011-03-01'),
    perCapitaIncome: ranked(150000, '2022-03-31', 1, DES),
    internet: { quarterStart: '2026-07-01', fixedMbps: 37.5, mobileMbps: 128.8, source: null },
  };
  const entries = districtFaq(facts);

  it('places the district among the 13', () => {
    expect(answerTo(entries, 'What is the population of Chamoli district?')).toBe(
      "3,91,605 people (3.92 lakh) at Census 2011, the 10th largest of Uttarakhand's 13 districts. There are 1,019 women for every 1,000 men."
    );
    expect(answerTo(entries, 'What is the per capita income')).toContain(
      "the highest of Uttarakhand's 13 districts"
    );
  });

  it('calls the last of 13 the smallest or lowest, not the 13th', () => {
    const last = districtFaq({
      ...facts,
      tehsils: ['Jakholi*', 'Ukhimath'],
      population: ranked(242285, '2011-03-01', 13),
      perCapitaIncome: ranked(93160, '2022-03-31', 13, DES),
    });

    expect(answerTo(last, 'What is the population')).toContain(
      "the smallest of Uttarakhand's 13 districts"
    );
    expect(answerTo(last, 'What is the per capita income')).toContain(
      "the lowest of Uttarakhand's 13 districts"
    );
    expect(answerTo(last, 'Where is')).toContain('2 tehsils: Jakholi and Ukhimath.');
  });

  it('says where it is, with headquarters and tehsils, in English and Hindi', () => {
    expect(answerTo(entries, 'Where is Chamoli district?')).toBe(
      'Chamoli is in the Garhwal division of Uttarakhand, and its headquarters is Gopeshwar. It has 2 tehsils: Chamoli and Joshimath.'
    );
    expect(answerTo(entries, 'चमोली कहाँ है?')).toBe(
      'चमोली उत्तराखंड के गढ़वाल मंडल में है; इसका मुख्यालय गोपेश्वर है।'
    );
  });

  it('gives internet speed with the months measured', () => {
    expect(answerTo(entries, 'What is the internet speed in Chamoli?')).toBe(
      'Average download speed in speed tests run in Chamoli from July to September 2026: 37.5 Mbps on fixed broadband and 128.8 Mbps on mobile.'
    );
  });
});

describe('connectivityFaq', () => {
  it('names the fastest and slowest districts per connection', () => {
    const entries = connectivityFaq(
      '2026-07-01',
      [
        {
          kind: 'fixed',
          fastest: { name: 'Dehradun', downloadMbps: 71.9 },
          slowest: { name: 'Champawat', downloadMbps: 20.1 },
          stateAverageMbps: 45,
        },
        {
          kind: 'mobile',
          fastest: { name: 'Haridwar', downloadMbps: 150 },
          slowest: { name: 'Pithoragarh', downloadMbps: 60 },
          stateAverageMbps: 110,
        },
      ],
      null
    );

    expect(answerTo(entries, 'What is the average')).toBe(
      'The average download speed is 110 Mbps on mobile and 45 Mbps on fixed broadband, from speed tests run from July to September 2026.'
    );
    expect(answerTo(entries, 'Which district in Uttarakhand has the fastest')).toBe(
      'On fixed broadband, Dehradun (71.9 Mbps); on mobile, Haridwar (150 Mbps), measured from July to September 2026.'
    );
  });

  it('answers nothing when there are no measurements', () => {
    expect(connectivityFaq('2026-07-01', [], null)).toEqual([]);
  });
});

describe('budgetFaq', () => {
  const BUDGET_PDF = { label: 'Budget Directorate', url: 'https://budget.uk.gov.in/2026-27.pdf' };
  const entries = budgetFaq({
    fiscalYear: '2026-27',
    totalExpenditure: 1117032100,
    revenueExpenditure: 649894400,
    capitalExpenditure: 467137700,
    totalReceipts: 1101431200,
    document: BUDGET_PDF,
    previous: { fiscalYear: '2025-26', totalExpenditure: 1011753300 },
    departments: [
      {
        name: 'Finance, Taxes, Planning, Secretariat and Miscellaneous Services',
        total: 569060514,
        share: 50.94,
      },
      { name: 'Education, Sports, Youth Welfare and Culture', total: 126606000, share: 11.33 },
      { name: 'Medical and Family Welfare', total: 45464700, share: 4.07 },
    ],
  });

  it('states the total in crore and lakh crore, from thousands of rupees', () => {
    expect(answerTo(entries, 'What is the budget of Uttarakhand for 2026-27?')).toBe(
      '₹1,11,703.21 crore (about ₹1.12 lakh crore) in total expenditure, as estimated in the 2026-27 budget: ₹64,989.44 crore on the revenue account and ₹46,713.77 crore on the capital account. Total receipts are estimated at ₹1,10,143.12 crore.'
    );
  });

  it('compares with the year before', () => {
    expect(answerTo(entries, "How does Uttarakhand's 2026-27 budget compare")).toContain(
      'up 10.4% from ₹1,01,175.33 crore in 2025-26'
    );
  });

  it('answers education and health from the matching demands', () => {
    expect(answerTo(entries, 'How much is allocated to education')).toBe(
      '₹12,660.60 crore under Education, Sports, Youth Welfare and Culture, 11.33% of the total of all demands for grants.'
    );
    expect(answerTo(entries, 'How much is allocated to health')).toContain(
      'Medical and Family Welfare'
    );
  });

  it('points to the official PDF and answers in Hindi', () => {
    expect(entries.find((e) => e.question.includes('PDF'))?.source).toEqual(BUDGET_PDF);
    expect(answerTo(entries, 'उत्तराखंड का बजट 2026-27 कितना है?')).toContain('₹1,11,703.21 करोड़');
  });

  it('skips department questions for years published without demands', () => {
    const summaryOnly = budgetFaq({
      fiscalYear: '2017-18',
      totalExpenditure: 399577900,
      revenueExpenditure: 300000000,
      capitalExpenditure: 99577900,
      totalReceipts: 399000000,
      document: null,
      previous: null,
      departments: [],
    });

    expect(summaryOnly[0]?.answer).toMatch(/^₹39,957.79 crore in total expenditure/);
    expect(summaryOnly.map((entry) => entry.question)).toEqual([
      'What is the budget of Uttarakhand for 2017-18?',
      'उत्तराखंड का बजट 2017-18 कितना है?',
    ]);
  });
});
