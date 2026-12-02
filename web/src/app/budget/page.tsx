import type { Metadata } from 'next';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { BudgetPage, budgetSeo } from '@/features/governance/components/budget-page';
import { fetchDepartmentBudget } from '@/features/governance/services';
import { buildPageMetadata } from '@/lib/seo';

/** A budget changes once a year; the hour is for corrections to the dataset. */
export const revalidate = 3600;

/** The latest year's budget, which is what "uttarakhand budget" searches want. */
export async function generateMetadata(): Promise<Metadata> {
  const budget = await fetchDepartmentBudget().catch(() => null);
  const seo = budgetSeo(budget);
  const year = budget?.fiscalYear;
  return buildPageMetadata({
    ...seo,
    path: '/budget',
    keywords: year
      ? [`Uttarakhand budget ${year}`, `Uttarakhand budget ${year} pdf`, `उत्तराखंड बजट ${year}`]
      : ['Uttarakhand budget'],
  });
}

export default async function LatestBudgetPage() {
  const budget = await fetchDepartmentBudget().catch(() => null);
  return (
    <DashboardLayout>
      <BudgetPage budget={budget} />
    </DashboardLayout>
  );
}
