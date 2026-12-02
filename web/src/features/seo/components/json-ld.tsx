import { toJsonLd, type JsonLdNode } from '../structured-data';

/** Structured data for search engines and assistants; renders nothing visible. */
export function JsonLd({ nodes }: { nodes: JsonLdNode[] }) {
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(nodes) }} />
  );
}
