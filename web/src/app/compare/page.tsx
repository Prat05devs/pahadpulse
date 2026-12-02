import React from 'react';
import { AlertCircle, GitCompare } from 'lucide-react';
import { buildPageMetadata } from '@/lib/seo';
import { JsonLd, pageNodes } from '@/features/seo';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';
import { apiClient } from '@/lib/api';
import { z } from 'zod';
import { DistrictSummarySchema } from '@/features/dashboard/schemas';
import { fetchIndicatorComparison } from '@/features/indicators/services';
import { ComparisonTable } from '@/features/indicators/components/comparison-table';
import { DistrictPicker } from '@/features/indicators/components/district-picker';
import { BusinessComparisonScreen } from '@/features/business/components/business-comparison-screen';
import { QueryProvider } from '@/components/providers/query-provider';
import { BusinessSchemeDirectory } from '@/features/business/components/business-scheme-directory';

const SEO = {
  title: 'Compare Uttarakhand Districts Side by Side',
  description:
    'Compare Uttarakhand districts across 60+ public indicators and explore scenario-based business potential with Pahad Pulse’s transparent decision engine.',
  path: '/compare',
} as const;

export const metadata = buildPageMetadata({
  ...SEO,
  keywords: [
    'compare Uttarakhand districts',
    'Uttarakhand business opportunities',
    'district comparison India',
  ],
});

/** An hour. Figures and scheme status change through versioned source refreshes. */
export const revalidate = 3600;

const DistrictListSchema = z.array(DistrictSummarySchema);

interface ComparePageProps {
  searchParams: Promise<{ a?: string; b?: string }>;
}

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const { a, b } = await searchParams;

  let districts = null;
  let error: string | null = null;

  try {
    districts = await apiClient.get('/areas/districts', DistrictListSchema);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Failed to load districts';
  }

  const known = new Set((districts ?? []).map((district) => district.slug));
  // A slug from the URL is untrusted input; fall back to empty string if not found.
  const slugA = a !== undefined && known.has(a) ? a : '';
  const slugB = b !== undefined && known.has(b) && b !== slugA ? b : '';

  let comparison = null;
  let comparisonError: string | null = null;

  if (districts !== null && slugA && slugB) {
    try {
      comparison = await fetchIndicatorComparison(slugA, slugB);
    } catch (err) {
      comparisonError = err instanceof Error ? err.message : 'Comparison unavailable';
    }
  }

  const nameOf = (slug: string) =>
    districts?.find((district) => district.slug === slug)?.name.en ?? slug;

  return (
    <DashboardLayout>
      <JsonLd nodes={pageNodes(SEO, 'Compare districts')} />
      <div className="min-h-full">
        <header className="border-b border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-accent">
              Analysis Engine
            </p>
            <h1 className="flex items-center gap-2 font-display text-2xl font-semibold leading-tight tracking-[-0.025em] sm:text-3xl text-text-light">
              <GitCompare className="size-6 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Pahad Pulse Comparison Engine
            </h1>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              We have engineered a robust comparison engine that dynamically processes thousands of
              socio-economic data points across demographics, infrastructure, and economics. We are
              incredibly proud of the comprehensive data warehouse we have built for Uttarakhand,
              allowing you to instantly benchmark any two districts across 60+ key indicators with
              raw, unadulterated precision.
            </p>
          </div>
        </header>

        <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          {error !== null && (
            <section
              className="surface-card flex flex-col items-start gap-3 p-4 sm:flex-row sm:gap-4 sm:p-6"
              role="alert"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <AlertCircle className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">Unable to load districts</h2>
                <p className="mt-1 text-sm text-muted-foreground">{error}</p>
              </div>
            </section>
          )}

          {districts !== null && districts.length > 0 && (
            <>
              <div className="surface-card p-6 shadow-sm rounded-xl">
                <DistrictPicker
                  districts={districts.map((district) => ({
                    slug: district.slug,
                    nameEn: district.name.en,
                    nameHi: district.name.hi,
                  }))}
                  selectedA={slugA}
                  selectedB={slugB}
                />
              </div>

              {comparisonError !== null && (
                <p className="text-sm text-muted-foreground">
                  Comparison unavailable — {comparisonError}
                </p>
              )}

              {comparison !== null && comparison.rows.length > 0 && (
                <ComparisonTable
                  comparison={comparison}
                  nameA={nameOf(slugA)}
                  nameB={nameOf(slugB)}
                />
              )}

              {comparison !== null && comparison.rows.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No indicator has a published value for both districts yet.
                </p>
              )}

              <div id="business" className="pt-10 mt-10 border-t border-border">
                <div className="mb-8">
                  <h2 className="text-2xl font-display font-bold text-text-light flex items-center gap-2">
                    Ease of Doing Business Engine
                  </h2>
                  <p className="text-muted-foreground mt-3 text-sm max-w-3xl leading-relaxed">
                    Choose a business type and two districts. The engine combines current
                    connectivity measurements with published tourism, market, workforce and
                    development evidence, then adds scenario-relevant state budget context and
                    verified support schemes. Every source and vintage is disclosed, and factors
                    without comparable district evidence are not scored. Results indicate relative,
                    data-supported suitability—not guaranteed profitability.
                  </p>
                </div>

                <QueryProvider>
                  <BusinessComparisonScreen districts={districts} />
                  <BusinessSchemeDirectory />
                </QueryProvider>
              </div>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
