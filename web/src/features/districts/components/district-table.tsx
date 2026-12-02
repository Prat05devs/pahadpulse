import Link from 'next/link';
import type { DistrictRow, FaqSource, RankedValue } from '@/features/seo';
import { divisionName, fiscalYear, formatCount, formatDecimal, yearOf } from '@/features/seo';

const dash = <span className="text-muted-foreground">—</span>;

function firstWith(
  rows: DistrictRow[],
  key: 'population' | 'literacy' | 'sexRatio' | 'perCapitaIncome'
): RankedValue | null {
  return rows.find((row) => row[key] !== null)?.[key] ?? null;
}

function SourceLink({ source }: { source: FaqSource }) {
  return source.url !== null ? (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer noopener"
      className="underline underline-offset-2 hover:text-text-light"
    >
      {source.label}
    </a>
  ) : (
    <>{source.label}</>
  );
}

/**
 * Every district in one table, largest population first.
 *
 * The carousel above is for browsing; this is for the reader who searched "uttarakhand
 * district list with population" and wants the whole list at once. Each column names the year
 * it describes in its header, and the sources are linked under the table.
 */
export function DistrictTable({ rows }: { rows: DistrictRow[] }) {
  const sorted = [...rows].sort(
    (a, b) =>
      (a.population?.rank ?? Number.MAX_SAFE_INTEGER) -
        (b.population?.rank ?? Number.MAX_SAFE_INTEGER) || a.en.localeCompare(b.en)
  );
  const population = firstWith(rows, 'population');
  const literacy = firstWith(rows, 'literacy');
  const sexRatio = firstWith(rows, 'sexRatio');
  const income = firstWith(rows, 'perCapitaIncome');
  const sources = new Map<string, FaqSource>();
  for (const figure of [population, literacy, sexRatio, income]) {
    if (figure?.source) sources.set(figure.source.label, figure.source);
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[52rem] text-sm">
          <caption className="sr-only">
            The districts of Uttarakhand with division, headquarters, population, literacy rate, sex
            ratio and per-capita income
          </caption>
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-medium">
                District
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Division
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Headquarters
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Population{population ? ` (${yearOf(population.vintage)})` : ''}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Literacy{literacy ? ` (${yearOf(literacy.vintage)})` : ''}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Women per 1,000 men{sexRatio ? ` (${yearOf(sexRatio.vintage)})` : ''}
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Per-capita income{income ? ` (${fiscalYear(income.vintage)})` : ''}
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr key={row.slug} className="border-b border-border last:border-0">
                <th scope="row" className="px-4 py-3 text-left font-medium">
                  <Link
                    className="underline-offset-2 hover:underline"
                    href={`/districts/${row.slug}`}
                  >
                    {row.en}
                  </Link>
                  {row.hi !== '' && (
                    <span lang="hi" className="ml-2 font-normal text-muted-foreground">
                      {row.hi}
                    </span>
                  )}
                </th>
                <td className="px-4 py-3 text-muted-foreground">
                  {divisionName(row.division) ?? dash}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{row.headquarters ?? dash}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {row.population ? formatCount(row.population.value) : dash}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {row.literacy ? `${formatDecimal(row.literacy.value, 2)}%` : dash}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {row.sexRatio ? formatCount(row.sexRatio.value) : dash}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {row.perCapitaIncome ? `₹${formatCount(row.perCapitaIncome.value)}` : dash}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sources.size > 0 && (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Sources:{' '}
          {[...sources.values()].map((source, index) => (
            <span key={source.label}>
              {index > 0 && '; '}
              <SourceLink source={source} />
            </span>
          ))}
          . Per-capita income is district domestic product per person at current prices.
        </p>
      )}
    </div>
  );
}
