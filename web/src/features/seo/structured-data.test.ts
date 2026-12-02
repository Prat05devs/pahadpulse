import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/lib/seo';
import { districtNodes, toJsonLd } from './structured-data';

const DEHRADUN = {
  slug: 'dehradun',
  nameEn: 'Dehradun',
  nameHi: 'देहरादून',
  headquarters: 'Dehradun',
  centroid: { lat: 30.3165, lng: 78.0322 },
  lgdCode: '49',
};

describe('toJsonLd', () => {
  it('cannot be closed early by a </script> inside the data', () => {
    const json = toJsonLd([{ name: '</script><script>alert(1)</script>' }]);

    expect(json).not.toContain('<');
    expect(JSON.parse(json)['@graph'][0].name).toBe('</script><script>alert(1)</script>');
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
        url: `${SITE_URL}/districts/dehradun`,
        containedInPlace: { '@id': `${SITE_URL}/#uttarakhand` },
        geo: { '@type': 'GeoCoordinates', latitude: 30.3165, longitude: 78.0322 },
        identifier: expect.objectContaining({ propertyID: 'LGD district code', value: '49' }),
      })
    );
  });

  it('builds the Home › Districts › district trail', () => {
    const trail = districtNodes(DEHRADUN).find((node) => node['@type'] === 'BreadcrumbList');

    expect(trail?.itemListElement).toEqual([
      expect.objectContaining({ position: 1, item: `${SITE_URL}/` }),
      expect.objectContaining({ position: 2, item: `${SITE_URL}/districts` }),
      expect.objectContaining({
        position: 3,
        name: 'Dehradun',
        item: `${SITE_URL}/districts/dehradun`,
      }),
    ]);
  });

  it('ties the state to its Wikidata entry', () => {
    const state = districtNodes(DEHRADUN).find((node) => node['@type'] === 'State');

    expect(state?.sameAs).toContain('https://www.wikidata.org/wiki/Q1499');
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
