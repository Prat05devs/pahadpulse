import { SITE_NAME, SITE_URL } from '@/lib/seo';
import type { FaqEntry } from './facts';

/**
 * schema.org structured data (JSON-LD) for the public pages.
 *
 * Search engines and AI assistants read this to know what a page is about: which place, which
 * figures, from whom. Every node states only what the page visibly shows. Google treats
 * markup that says more than the page as spam, and an assistant quoting a figure a reader
 * cannot find on the page is the failure this product exists to prevent.
 *
 * The ids match the root layout's Organization and WebSite nodes, so every page joins one
 * graph: this page, on this website, by this organisation, about this state.
 */

export type JsonLdNode = Record<string, unknown>;

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const UTTARAKHAND_ID = `${SITE_URL}/#uttarakhand`;

/** The state, tied to its Wikipedia and Wikidata (Q1499) entries so it cannot be mistaken. */
const UTTARAKHAND_NODE: JsonLdNode = {
  '@type': 'State',
  '@id': UTTARAKHAND_ID,
  name: 'Uttarakhand',
  alternateName: ['उत्तराखण्ड', 'उत्तराखंड', 'Uttaranchal'],
  containedInPlace: { '@type': 'Country', name: 'India' },
  sameAs: ['https://en.wikipedia.org/wiki/Uttarakhand', 'https://www.wikidata.org/wiki/Q1499'],
};

function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

/**
 * Serialises a graph for a `<script type="application/ld+json">`.
 *
 * Nodes sharing an `@id` are kept once, so builders can each include the state without the
 * page repeating it. `<` is escaped because the graph carries API text: a `</script>` inside
 * a name would end the element early and let the rest run as HTML.
 */
export function toJsonLd(nodes: JsonLdNode[]): string {
  const seen = new Set<unknown>();
  const graph = nodes.filter((node) => {
    const id = node['@id'];
    if (id === undefined) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c'
  );
}

export interface PageSeo {
  title: string;
  description: string;
  path: string;
}

export interface Crumb {
  name: string;
  path: string;
}

/**
 * The page, its place on the site and what it is about — for every indexable page.
 *
 * `trail` is the path below Home, ending with this page; a top-level page passes only its own
 * name.
 */
export function pageNodes(page: PageSeo, trail: Crumb[] | string): JsonLdNode[] {
  const url = absoluteUrl(page.path);
  const crumbs: Crumb[] = [
    { name: SITE_NAME, path: '/' },
    ...(typeof trail === 'string' ? [{ name: trail, path: page.path }] : trail),
  ];
  return [
    {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: page.title,
      description: page.description,
      inLanguage: 'en-IN',
      isPartOf: { '@id': WEBSITE_ID },
      publisher: { '@id': ORGANIZATION_ID },
      about: { '@id': UTTARAKHAND_ID },
      ...(crumbs.length > 1 ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
    },
    ...(crumbs.length > 1
      ? [
          {
            '@type': 'BreadcrumbList',
            '@id': `${url}#breadcrumb`,
            itemListElement: crumbs.map((crumb, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: crumb.name,
              item: absoluteUrl(crumb.path),
            })),
          },
        ]
      : []),
    UTTARAKHAND_NODE,
  ];
}

/** The questions a page answers in its visible "quick answers", as a FAQPage. */
export function faqNodes(path: string, entries: FaqEntry[]): JsonLdNode[] {
  if (entries.length === 0) return [];
  const url = absoluteUrl(path);
  return [
    {
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      url,
      isPartOf: { '@id': `${url}#webpage` },
      mainEntity: entries.map((entry) => {
        const language = entry.lang ? { inLanguage: entry.lang } : {};
        const source = entry.source ? ` Source: ${entry.source.label}.` : '';
        return {
          '@type': 'Question',
          name: entry.question,
          ...language,
          acceptedAnswer: { '@type': 'Answer', text: `${entry.answer}${source}`, ...language },
        };
      }),
    },
  ];
}

export interface MeasuredValue {
  name: string;
  /** Left out when the dataset is a table and the variable has a value per row. */
  value?: number;
  /** Plain-language unit, e.g. "percent", "people", "INR". */
  unitText?: string;
  /** The date the value describes, `YYYY-MM-DD`. */
  date?: string;
}

export interface DatasetInput {
  path: string;
  name: string;
  /** 50 to 5,000 characters: Google's Dataset requirement. */
  description: string;
  /** The place the figures describe: `uttarakhand` or a district's place node id. */
  about?: string;
  values: MeasuredValue[];
  /** Links to the original publications. */
  basedOn: Array<string | null>;
  temporalCoverage?: string;
  license?: string;
  keywords?: string[];
}

/**
 * The figures a page presents, as a Dataset that Google Dataset Search and assistants can cite.
 *
 * Pahad Pulse compiled the table; it did not produce the figures. Each original publication is
 * listed in `isBasedOn`, so a reader following the markup lands on the source document.
 */
export function datasetNode(input: DatasetInput): JsonLdNode {
  const url = absoluteUrl(input.path);
  const basedOn = [...new Set(input.basedOn.filter((link): link is string => link !== null))];
  return {
    '@type': 'Dataset',
    '@id': `${url}#dataset`,
    name: input.name,
    description: input.description,
    url,
    creator: { '@id': ORGANIZATION_ID },
    publisher: { '@id': ORGANIZATION_ID },
    isAccessibleForFree: true,
    inLanguage: 'en-IN',
    spatialCoverage: { '@id': input.about ?? UTTARAKHAND_ID },
    ...(input.temporalCoverage ? { temporalCoverage: input.temporalCoverage } : {}),
    ...(input.license ? { license: input.license } : {}),
    ...(input.keywords && input.keywords.length > 0 ? { keywords: input.keywords } : {}),
    ...(basedOn.length > 0 ? { isBasedOn: basedOn } : {}),
    variableMeasured: input.values.map((measured) => ({
      '@type': 'PropertyValue',
      name: measured.name,
      ...(measured.value !== undefined ? { value: measured.value } : {}),
      ...(measured.unitText ? { unitText: measured.unitText } : {}),
      ...(measured.date ? { observationDate: measured.date } : {}),
    })),
  };
}

/** The `start/end` range spanned by a set of `YYYY-MM-DD` dates, or undefined for none. */
export function temporalRange(dates: string[]): string | undefined {
  const sorted = [...new Set(dates)].sort();
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === undefined || last === undefined) return undefined;
  return first === last ? first : `${first}/${last}`;
}

export interface DistrictPlace {
  slug: string;
  nameEn: string;
  nameHi: string;
  headquarters: string | null;
  centroid: { lat: number; lng: number } | null;
  lgdCode: string | null;
}

export function districtPlaceId(slug: string): string {
  return `${absoluteUrl(`/districts/${slug}`)}#place`;
}

/** A district as a place inside the state, with its LGD code and centre point. */
export function districtNodes(district: DistrictPlace): JsonLdNode[] {
  const url = absoluteUrl(`/districts/${district.slug}`);
  return [
    {
      '@type': 'AdministrativeArea',
      '@id': districtPlaceId(district.slug),
      name: `${district.nameEn} district`,
      alternateName: [district.nameEn, district.nameHi].filter((name) => name !== ''),
      url,
      containedInPlace: { '@id': UTTARAKHAND_ID },
      ...(district.centroid
        ? {
            geo: {
              '@type': 'GeoCoordinates',
              latitude: district.centroid.lat,
              longitude: district.centroid.lng,
            },
          }
        : {}),
      ...(district.lgdCode
        ? {
            identifier: {
              '@type': 'PropertyValue',
              propertyID: 'LGD district code',
              value: district.lgdCode,
            },
          }
        : {}),
      ...(district.headquarters ? { description: `Headquarters: ${district.headquarters}` } : {}),
    },
    UTTARAKHAND_NODE,
  ];
}

/** An ordered list of pages, such as the 13 district pages. */
export function itemListNode(path: string, name: string, items: Crumb[]): JsonLdNode {
  const url = absoluteUrl(path);
  return {
    '@type': 'ItemList',
    '@id': `${url}#list`,
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}

export interface CatalogEntry {
  key: string;
  publisher: string;
  attribution: string;
  url: string | null;
  licence: string;
}

/** Every source the platform reads, as a DataCatalog of the original datasets. */
export function dataCatalogNode(path: string, entries: CatalogEntry[]): JsonLdNode {
  const url = absoluteUrl(path);
  return {
    '@type': 'DataCatalog',
    '@id': `${url}#catalog`,
    name: 'Data sources behind Pahad Pulse',
    description:
      'Every official and open dataset Pahad Pulse reads to describe Uttarakhand, with the organisation that publishes it, its licence and a link to the original.',
    url,
    publisher: { '@id': ORGANIZATION_ID },
    about: { '@id': UTTARAKHAND_ID },
    dataset: entries.map((entry) => ({
      '@type': 'Dataset',
      '@id': `${url}#source-${entry.key}`,
      name: entry.attribution.replace(/^Source:\s*/i, ''),
      description: `${entry.attribution.replace(/^Source:\s*/i, '')}. Published by ${entry.publisher}. Licence: ${entry.licence}.`,
      creator: { '@type': 'Organization', name: entry.publisher },
      ...(entry.url ? { url: entry.url } : {}),
    })),
  };
}
