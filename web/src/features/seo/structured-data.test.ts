import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/lib/seo';
import {
  dataCatalogNode,
  datasetNode,
  districtNodes,
  faqNodes,
  pageNodes,
  temporalRange,
  toJsonLd,
} from './structured-data';

const DEHRADUN = {
  slug: 'dehradun',
  nameEn: 'Dehradun',
  nameHi: 'देहरादून',
  headquarters: 'Dehradun',
  centroid: { lat: 30.3165, lng: 78.0322 },
  lgdCode: '49',
};

const PAGE = { title: 'Uttarakhand Road Status', description: 'Closed roads.', path: '/roads' };

describe('toJsonLd', () => {
  it('cannot be closed early by a </script> inside the data', () => {
    const json = toJsonLd([{ name: '</script><script>alert(1)</script>' }]);

    expect(json).not.toContain('<');
    expect(JSON.parse(json)['@graph'][0].name).toBe('</script><script>alert(1)</script>');
  });

  it('keeps one copy of a node that several builders include', () => {
    const graph = JSON.parse(toJsonLd([...pageNodes(PAGE, 'Roads'), ...districtNodes(DEHRADUN)]))[
      '@graph'
    ] as Array<Record<string, unknown>>;

    expect(graph.filter((node) => node['@type'] === 'State')).toHaveLength(1);
  });
});

describe('pageNodes', () => {
  it('describes the page and its trail from Home', () => {
    const [page, trail] = pageNodes(PAGE, 'Road status');

    expect(page).toEqual(
      expect.objectContaining({
        '@type': 'WebPage',
        url: `${SITE_URL}/roads`,
        name: 'Uttarakhand Road Status',
        about: { '@id': `${SITE_URL}/#uttarakhand` },
      })
    );
    expect(trail?.itemListElement).toEqual([
      expect.objectContaining({ position: 1, item: `${SITE_URL}/` }),
      expect.objectContaining({ position: 2, name: 'Road status', item: `${SITE_URL}/roads` }),
    ]);
  });

  it('gives the home page no breadcrumb', () => {
    const nodes = pageNodes({ ...PAGE, path: '/' }, []);

    expect(nodes.some((node) => node['@type'] === 'BreadcrumbList')).toBe(false);
    expect(nodes[0]).not.toHaveProperty('breadcrumb');
  });

  it('ties the state to its Wikidata entry', () => {
    const state = pageNodes(PAGE, 'Roads').find((node) => node['@type'] === 'State');

    expect(state?.sameAs).toContain('https://www.wikidata.org/wiki/Q1499');
  });
});

describe('districtNodes', () => {
  it('places the district inside Uttarakhand, with its code and coordinates', () => {
    const [place] = districtNodes(DEHRADUN);

    expect(place).toEqual(
      expect.objectContaining({
        '@type': 'AdministrativeArea',
        name: 'Dehradun district',
        alternateName: ['Dehradun', 'देहरादून'],
        containedInPlace: { '@id': `${SITE_URL}/#uttarakhand` },
        geo: { '@type': 'GeoCoordinates', latitude: 30.3165, longitude: 78.0322 },
        identifier: expect.objectContaining({ propertyID: 'LGD district code', value: '49' }),
      })
    );
  });

  it('leaves out what the source does not supply', () => {
    const [place] = districtNodes({
      ...DEHRADUN,
      nameHi: '',
      headquarters: null,
      centroid: null,
      lgdCode: null,
    });

    expect(place?.alternateName).toEqual(['Dehradun']);
    expect(place).not.toHaveProperty('geo');
    expect(place).not.toHaveProperty('identifier');
    expect(place).not.toHaveProperty('description');
  });
});

describe('faqNodes', () => {
  it('repeats each answer with its source, in its own language', () => {
    const [faq] = faqNodes('/', [
      {
        question: 'How many districts are there in Uttarakhand?',
        answer: 'Uttarakhand has 13 districts.',
      },
      {
        question: 'उत्तराखंड में कितने जिले हैं?',
        answer: '13 जिले।',
        lang: 'hi',
        source: { label: 'LGD', url: null },
      },
    ]);

    expect(faq?.mainEntity).toEqual([
      expect.objectContaining({
        name: 'How many districts are there in Uttarakhand?',
        acceptedAnswer: { '@type': 'Answer', text: 'Uttarakhand has 13 districts.' },
      }),
      expect.objectContaining({
        inLanguage: 'hi',
        acceptedAnswer: expect.objectContaining({
          text: '13 जिले। Source: LGD.',
          inLanguage: 'hi',
        }),
      }),
    ]);
  });

  it('adds nothing when the page answers nothing', () => {
    expect(faqNodes('/', [])).toEqual([]);
  });
});

describe('datasetNode', () => {
  it('credits the original publications and drops missing links', () => {
    const dataset = datasetNode({
      path: '/',
      name: 'Uttarakhand state figures',
      description: 'Headline figures for Uttarakhand, each linked to its publisher.',
      values: [
        { name: 'Population', value: 10086292, unitText: 'count', date: '2011-03-01' },
        { name: 'Sex ratio' },
      ],
      basedOn: ['https://censusindia.gov.in', null, 'https://censusindia.gov.in'],
    });

    expect(dataset.isBasedOn).toEqual(['https://censusindia.gov.in']);
    expect(dataset.variableMeasured).toEqual([
      expect.objectContaining({
        name: 'Population',
        value: 10086292,
        observationDate: '2011-03-01',
      }),
      { '@type': 'PropertyValue', name: 'Sex ratio' },
    ]);
  });
});

describe('temporalRange', () => {
  it('spans the earliest to the latest date', () => {
    expect(temporalRange(['2026-03-31', '2011-03-01', '2023-01-01'])).toBe('2011-03-01/2026-03-31');
    expect(temporalRange(['2011-03-01'])).toBe('2011-03-01');
    expect(temporalRange([])).toBeUndefined();
  });
});

describe('dataCatalogNode', () => {
  it('lists each source under its publisher', () => {
    const catalog = dataCatalogNode('/sources', [
      {
        key: 'census-2011',
        publisher: 'Office of the Registrar General',
        attribution: 'Source: Census of India 2011',
        url: 'https://censusindia.gov.in',
        licence: 'GODL',
      },
    ]);

    expect(catalog.dataset).toEqual([
      expect.objectContaining({
        name: 'Census of India 2011',
        creator: { '@type': 'Organization', name: 'Office of the Registrar General' },
        url: 'https://censusindia.gov.in',
      }),
    ]);
  });
});
