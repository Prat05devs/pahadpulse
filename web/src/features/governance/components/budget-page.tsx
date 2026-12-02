import { ExternalLink } from 'lucide-react';
import {
  JsonLd,
  QuickAnswers,
  budgetFaq,
  croreFromThousands,
  datasetNode,
  faqNodes,
  pageNodes,
  type BudgetFacts,
  type Crumb,
  type PageSeo,
} from '@/features/seo';
import type { BudgetReport } from '../schemas';
import { BudgetAllocationSection } from './budget-allocation-section';

const FALLBACK_SEO: PageSeo = {
  title: 'Uttarakhand Budget by Year and Department',
  description:
    'Uttarakhand state budget estimates from 2008-09 onward: total outlay, revenue and capital, and the allocation to each department, with the official Budget at a Glance PDFs.',
  path: '/budget',
};

/** The address of one year's page: the latest year lives at plain `/budget`. */
export function budgetPath(year: string, latest: string | undefined): string {
  return year === latest ? '/budget' : `/budget/${year}`;
}

/** Title and description phrased as searched: "uttarakhand budget 2026-27". */
export function budgetSeo(budget: BudgetReport | null): PageSeo {
  const year = budget?.fiscalYear ?? null;
  const summary = budget?.summary ?? null;
  if (budget === null || year === null || summary === null) return FALLBACK_SEO;
  const oldest = budget.availableYears.at(-1);
  const departments =
    budget.departments.length > 0
      ? `, and the allocation to each of its ${budget.departments.length} demands for grants`
      : '';
  return {
    title:
      budget.departments.length > 0
        ? `Uttarakhand Budget ${year} by Department`
        : `Uttarakhand Budget ${year}: Revenue & Capital`,
    description: `Uttarakhand's ${year} budget estimate: ${croreFromThousands(summary.totalExpenditure)} in total, split into revenue and capital${departments}. With the official PDF${oldest ? ` and every budget since ${oldest}` : ''}.`,
    path: budgetPath(year, budget.availableYears[0]),
  };
}

function budgetFacts(budget: BudgetReport): BudgetFacts | null {
  const { fiscalYear: year, summary } = budget;
  if (year === null || summary === null) return null;
  const index = budget.history.findIndex((entry) => entry.fiscalYear === year);
  const previous = index === -1 ? undefined : budget.history[index + 1];
  return {
    fiscalYear: year,
    totalExpenditure: summary.totalExpenditure,
    revenueExpenditure: summary.revenueExpenditure,
    capitalExpenditure: summary.capitalExpenditure,
    totalReceipts: summary.totalReceipts,
    document: {
      label:
        summary.provenance?.department.en ??
        'Budget Directorate, Finance Department, Government of Uttarakhand',
      url: summary.documentUrl,
    },
    previous:
      previous === undefined
        ? null
        : { fiscalYear: previous.fiscalYear, totalExpenditure: previous.totalExpenditure },
    departments: [...budget.departments]
      .sort((a, b) => b.total - a.total)
      .map(({ name, total, share }) => ({ name, total, share })),
  };
}

/** A financial year as an ISO interval: "2026-27" → "2026-04-01/2027-03-31". */
function fiscalInterval(year: string): string | undefined {
  const start = Number(year.slice(0, 4));
  return Number.isFinite(start) ? `${start}-04-01/${start + 1}-03-31` : undefined;
}

/**
 * One year of the state budget, as a public page.
 *
 * The governance workspace shows the same explorer among district signals and warnings; this
 * page is the budget alone, at an address per year, for the people who search
 * "uttarakhand budget 2026-27" and want the figure, the departments and the official PDF.
 */
export function BudgetPage({ budget }: { budget: BudgetReport | null }) {
  const seo = budgetSeo(budget);
  const facts = budget === null ? null : budgetFacts(budget);
  const faq = facts === null ? [] : budgetFaq(facts);
  const year = facts?.fiscalYear;
  const summary = budget?.summary ?? null;
  const trail: Crumb[] =
    seo.path === '/budget'
      ? [{ name: 'State budget', path: '/budget' }]
      : [
          { name: 'State budget', path: '/budget' },
          { name: year ?? 'Year', path: seo.path },
        ];

  const structuredData = [
    ...pageNodes(seo, trail),
    ...faqNodes(seo.path, faq),
    ...(facts === null || summary === null
      ? []
      : [
          datasetNode({
            path: seo.path,
            name: `Uttarakhand budget ${facts.fiscalYear}: receipts, expenditure and department allocations`,
            description: `The Uttarakhand state budget estimate for ${facts.fiscalYear} as published in Budget at a Glance by the Budget Directorate, Finance Department: revenue and capital receipts and expenditure${facts.departments.length > 0 ? `, and the provision under each of ${facts.departments.length} demands for grants` : ''}. Amounts in crore rupees.`,
            values: [
              { name: 'Total expenditure', value: summary.totalExpenditure / 10_000 },
              { name: 'Revenue expenditure', value: summary.revenueExpenditure / 10_000 },
              { name: 'Capital expenditure', value: summary.capitalExpenditure / 10_000 },
              { name: 'Total receipts', value: summary.totalReceipts / 10_000 },
            ].map((value) => ({ ...value, unitText: 'INR crore' })),
            basedOn: [summary.documentUrl, summary.provenance?.url ?? null],
            temporalCoverage: fiscalInterval(facts.fiscalYear),
            keywords: [
              `Uttarakhand budget ${facts.fiscalYear}`,
              'state budget',
              'demands for grants',
            ],
          }),
        ]),
  ];

  return (
    <div className="min-h-full">
      <JsonLd nodes={structuredData} />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">
            Public finance
          </p>
          <h1 className="mt-2 font-display text-2xl font-semibold leading-tight tracking-[-0.025em] text-text-light sm:text-3xl md:text-4xl">
            Uttarakhand Budget{year ? ` ${year}` : ''}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            The state budget estimate as published in the Budget Directorate&rsquo;s Budget at a
            Glance: the total outlay, receipts and, from 2018-19 onward, the provision for each
            department. Estimates are planned spending, not what was actually spent.
          </p>
          {summary !== null && year !== undefined && (
            <a
              href={summary.documentUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-accent transition-colors hover:bg-surface-hover"
            >
              Official Budget at a Glance {year} (PDF)
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 md:space-y-12 md:py-8 lg:px-8">
        <BudgetAllocationSection budget={budget} basePath="/budget" />
        <QuickAnswers
          id="budget-answers"
          title={year ? `Uttarakhand budget ${year}: quick answers` : 'Quick answers'}
          entries={faq}
        />
      </div>
    </div>
  );
}
