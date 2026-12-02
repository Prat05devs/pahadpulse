import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { IntelligenceWorkspace } from '@/features/intelligence/components/intelligence-workspace';
import { parseIntelligenceFilters } from '@/features/intelligence/model';
import { loadIntelligenceWorkspace } from '@/features/intelligence/workspace-data';
import { buildPageMetadata } from '@/lib/seo';
import { JsonLd, pageNodes } from '@/features/seo';

const SEO = {
  title: 'Uttarakhand Statistics by Sector',
  description:
    'Explore Uttarakhand public-data intelligence across demographics, health, education, economy, industry, and connectivity in one unified platform.',
  path: '/intelligence',
} as const;

export const metadata = buildPageMetadata({
  ...SEO,
  keywords: [
    'Uttarakhand development indicators',
    'Uttarakhand sector data',
    'Uttarakhand analytics',
  ],
});

export const revalidate = 3600;

interface IntelligencePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function IntelligencePage({ searchParams }: IntelligencePageProps) {
  const [data, rawFilters] = await Promise.all([loadIntelligenceWorkspace(), searchParams]);
  const filters = parseIntelligenceFilters(rawFilters);

  return (
    <DashboardLayout>
      <JsonLd nodes={pageNodes(SEO, 'Statistics')} />
      <IntelligenceWorkspace data={data} filters={filters} />
    </DashboardLayout>
  );
}
