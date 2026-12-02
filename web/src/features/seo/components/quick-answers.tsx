import type { FaqEntry } from '../facts';

interface QuickAnswersProps {
  /** Unique on the page: it labels the section. */
  id: string;
  title: string;
  description?: string;
  entries: FaqEntry[];
}

/**
 * Short answers to the questions people search, each with its source.
 *
 * Visible on purpose: the page's FAQPage markup must repeat what a reader can see, and the
 * answers are the most useful lines on the page for someone who arrived from a search.
 * Hindi entries carry `lang="hi"` so screen readers and search engines read them as Hindi.
 */
export function QuickAnswers({ id, title, description, entries }: QuickAnswersProps) {
  if (entries.length === 0) return null;

  return (
    <section aria-labelledby={id} className="rounded-lg border border-border bg-surface p-4 sm:p-5">
      <h2 id={id} className="text-lg font-semibold tracking-tight text-text-light sm:text-xl">
        {title}
      </h2>
      {description !== undefined && (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      )}
      <dl className="mt-4 divide-y divide-border">
        {entries.map((entry) => (
          <div key={entry.question} lang={entry.lang} className="py-3 first:pt-0 last:pb-0">
            <dt className="font-semibold text-text-light">{entry.question}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {entry.answer}
              {entry.source !== undefined && (
                <span className="mt-1 block text-xs">
                  {entry.lang === 'hi' ? 'स्रोत' : 'Source'}:{' '}
                  {entry.source.url !== null ? (
                    <a
                      href={entry.source.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline underline-offset-2 hover:text-text-light"
                    >
                      {entry.source.label}
                    </a>
                  ) : (
                    entry.source.label
                  )}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
