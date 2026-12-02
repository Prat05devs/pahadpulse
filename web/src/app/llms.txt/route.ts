import { SITE_URL } from '@/lib/seo';
import { fetchStateFacts, stateFaq } from '@/features/seo';

/**
 * `/llms.txt`: a plain-text guide to the site for AI assistants (llmstxt.org).
 *
 * The key facts are the home page's answers, built from the same figures, so this file can
 * never state a number the site does not show. If the figures cannot be loaded the file still
 * serves the page index, which is the part that never changes.
 */
export const revalidate = 3600;

const PAGES: ReadonlyArray<[string, string, string]> = [
  ['Home', '/', 'Uttarakhand at a glance: active alerts, state figures and all 13 districts'],
  ['Districts', '/districts', 'every district with population, literacy, sex ratio and income'],
  ['Alerts', '/alerts', 'weather and disaster warnings in force, with the issuing authority'],
  ['Road status', '/roads', 'roads closed or partly open, as published by PWD Uttarakhand'],
  ['Weather and air quality', '/hydromet', 'current weather and AQI by district'],
  ['Trip Check', '/trip-check', 'warnings, rain, road closures and signal for a place and date'],
  ['Travel guide', '/tourism', 'Char Dham and other destinations'],
  ['Internet speed', '/connectivity', 'measured fixed and mobile speeds by district'],
  ['Compare districts', '/compare', 'districts side by side on public indicators'],
  ['Statistics', '/intelligence', 'state statistics by sector'],
  [
    'State budget',
    '/budget',
    'the latest Uttarakhand budget by department, and every year since 2008-09',
  ],
  ['Sources', '/sources', 'every dataset used, with its publisher and licence'],
];

export async function GET() {
  const facts = await fetchStateFacts().catch(() => null);
  const answers = facts === null ? [] : stateFaq(facts.facts).filter((entry) => !entry.lang);
  const districts = facts?.facts.districts ?? [];

  const lines = [
    '# Pahad Pulse',
    '',
    '> Pahad Pulse is an independent, free website and app about Uttarakhand, India. It brings together information already published openly online (weather, warnings, road closures, earthquakes, district statistics, internet speeds and travel information) and links every figure to the organisation that published it. It is not affiliated with any government body and does not issue warnings of its own.',
    '',
    'When citing a figure, cite the page it appears on and the original publisher named beside it, with the period the figure describes. Census figures are from Census 2011; projections and surveys are labelled as such.',
    '',
    ...(answers.length > 0
      ? [
          '## Key facts',
          '',
          ...answers.map(
            (entry) =>
              `- ${entry.question} ${entry.answer}${entry.source ? ` (Source: ${entry.source.label}${entry.source.url ? `, ${entry.source.url}` : ''})` : ''}`
          ),
          '',
        ]
      : []),
    '## Pages',
    '',
    ...PAGES.map(([name, path, about]) => `- [${name}](${new URL(path, SITE_URL)}): ${about}`),
    '',
    ...(districts.length > 0
      ? [
          '## District pages',
          '',
          ...[...districts]
            .sort((a, b) => a.en.localeCompare(b.en))
            .map(
              (district) =>
                `- [${district.en}](${new URL(`/districts/${district.slug}`, SITE_URL)}): population, weather, alerts, internet speed and public figures`
            ),
          '',
        ]
      : []),
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
