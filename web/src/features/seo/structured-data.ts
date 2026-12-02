import { SITE_NAME, SITE_URL } from '@/lib/seo';

/**
 * schema.org structured data (JSON-LD) for district pages.
 *
 * Search engines and AI assistants read this to know which place a page is about without
 * guessing from the layout. It states only what the page visibly shows. The state is tied to
 * its Wikipedia and Wikidata (Q1499) entries so "Uttarakhand" cannot be confused with anything
 * else.
 */

export type JsonLdNode = Record<string, unknown>;

const UTTARAKHAND_ID = `${SITE_URL}/#uttarakhand`;

const UTTARAKHAND_NODE: JsonLdNode = {
  '@type': 'State',
  '@id': UTTARAKHAND_ID,
  name: 'Uttarakhand',
  alternateName: 'उत्तराखण्ड',
  containedInPlace: { '@type': 'Country', name: 'India' },
  sameAs: ['https://en.wikipedia.org/wiki/Uttarakhand', 'https://www.wikidata.org/wiki/Q1499'],
};

function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

/**
 * Serialises a graph for a `<script type="application/ld+json">`.
 *
 * `<` is escaped because the graph carries API text: a `</script>` inside a name would end
 * the element early and let the rest run as HTML.
 */
export function toJsonLd(nodes: JsonLdNode[]): string {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replace(
    /</g,
    '\\u003c'
  );
}

export interface DistrictPlace {
  slug: string;
  nameEn: string;
  nameHi: string;
  headquarters: string | null;
  centroid: { lat: number; lng: number } | null;
  lgdCode: string | null;
}

/** The district as a place inside the state, plus the Home › Districts › district trail. */
export function districtNodes(district: DistrictPlace): JsonLdNode[] {
  const url = absoluteUrl(`/districts/${district.slug}`);
  return [
    {
      '@type': 'AdministrativeArea',
      '@id': `${url}#place`,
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
    {
      '@type': 'BreadcrumbList',
      '@id': `${url}#breadcrumb`,
      itemListElement: [
        { name: SITE_NAME, path: '/' },
        { name: 'Districts', path: '/districts' },
        { name: district.nameEn, path: `/districts/${district.slug}` },
      ].map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: absoluteUrl(crumb.path),
      })),
    },
    UTTARAKHAND_NODE,
  ];
}
