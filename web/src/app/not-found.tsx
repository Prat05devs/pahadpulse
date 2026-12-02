import Link from 'next/link';
import type { Metadata } from 'next';
import { DashboardLayout } from '@/components/layouts/dashboard-layout';

/** Answered with HTTP 404, so search engines drop the address instead of indexing it. */
export const metadata: Metadata = {
  title: { absolute: 'Page not found | Pahad Pulse' },
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <DashboardLayout>
      <div className="min-h-screen bg-bg-light px-4 py-10 sm:px-6">
        <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">
          Page not found
        </h1>
        <p className="mt-2 text-muted-foreground">There is no page at this address.</p>
        <ul className="mt-6 flex flex-wrap gap-3">
          <li>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-md bg-accent px-4 font-semibold text-accent-foreground"
            >
              Home
            </Link>
          </li>
          <li>
            <Link
              href="/districts"
              className="inline-flex min-h-11 items-center rounded-md border border-border px-4 font-semibold"
            >
              All 13 districts
            </Link>
          </li>
        </ul>
      </div>
    </DashboardLayout>
  );
}
