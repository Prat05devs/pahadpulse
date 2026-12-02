import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { BudgetPage, budgetSeo } from '@/features/governance/components/budget-page';
import { fetchDepartmentBudget } from '@/features/governance/services';
import { buildPageMetadata } from '@/lib/seo';

export const revalidate = 3600;

const FISCAL_YEAR = /^\d{4}-\d{2}$/;

interface BudgetYearPageProps {
  params: Promise<{ year: string }>;
}

/**
 * One year's budget, or a 404 for a year the archive does not hold.
 *
 * The API answers any well-formed year with an empty report rather than an error, so the
 * archive's own list of years decides. A failed request is not a missing year: it renders the
 * page's "could not be loaded" state rather than telling search engines the year is gone.
 */
async function loadYear(year: string) {
  if (!FISCAL_YEAR.test(year)) notFound();
  const budget = await fetchDepartmentBudget(year).catch(() => null);
  if (budget !== null && !budget.availableYears.includes(year)) notFound();
  return budget;
}

/** Every archived year but the latest, which is served at `/budget`. */
export async function generateStaticParams(): Promise<Array<{ year: string }>> {
  try {
    const latest = await fetchDepartmentBudget();
    return latest.availableYears.slice(1).map((year) => ({ year }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: BudgetYearPageProps): Promise<Metadata> {
  const { year } = await params;
  const budget = await loadYear(year);
  const seo = budgetSeo(budget);
  return buildPageMetadata({
    ...seo,
    // The latest year's canonical is `/budget`, which `budgetSeo` already says.
    path: seo.path === '/budget' ? '/budget' : `/budget/${year}`,
    keywords: [
      `Uttarakhand budget ${year}`,
      `Uttarakhand budget ${year} pdf`,
      `उत्तराखंड बजट ${year}`,
    ],
  });
}

export default async function BudgetYearPage({ params }: BudgetYearPageProps) {
  const { year } = await params;
  const budget = await loadYear(year);
  return (
    <DashboardLayout>
      <BudgetPage budget={budget} />
    </DashboardLayout>
  );
}
