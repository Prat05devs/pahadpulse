import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HighwayLinesSchema } from './schemas';

/** Guards the generated file: a bad rebuild would otherwise only show as a half-empty map. */
describe('uttarakhand-highways.json', () => {
  const lines = HighwayLinesSchema.parse(
    JSON.parse(readFileSync('public/data/uttarakhand-highways.json', 'utf8'))
  );
  const refs = lines.highways.features.map((feature) => feature.properties.ref);

  it('has each highway once, including the main pilgrimage routes', () => {
    expect(new Set(refs).size).toBe(refs.length);
    expect(refs).toEqual(expect.arrayContaining(['NH7', 'NH34', 'NH107', 'NH9', 'SH10']));
  });

  it('draws both networks', () => {
    const count = (network: string) =>
      lines.highways.features.filter((feature) => feature.properties.network === network).length;
    expect(count('NH')).toBeGreaterThan(20);
    expect(count('SH')).toBeGreaterThan(20);
  });

  it('closes the state outline', () => {
    expect(lines.outline.length).toBeGreaterThan(100);
    expect(lines.outline.at(-1)).toEqual(lines.outline[0]);
  });
});
