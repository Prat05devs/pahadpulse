import { describe, expect, it, jest } from '@jest/globals';
import { ok } from 'neverthrow';

import type { RoadClosureRow } from '../models/road-closure.model.js';

const findByKey = jest.fn<() => Promise<unknown>>();
const findRowByKey = jest.fn<() => Promise<unknown>>();
jest.unstable_mockModule('../repositories/source.repository.js', () => ({
  SourceRepository: { findByKey, findRowByKey },
}));
const listForDisplay = jest.fn<() => Promise<unknown>>();
jest.unstable_mockModule('../repositories/road-closure.repository.js', () => ({
  RoadClosureRepository: { listForDisplay },
}));
jest.unstable_mockModule('../repositories/area.repository.js', () => ({ AreaRepository: {} }));
jest.unstable_mockModule('../repositories/road.repository.js', () => ({ RoadRepository: {} }));

const { listRoadClosures } = await import('./road.controller.js');

const NOW = new Date('2026-12-09T04:00:00Z');

function row(id: number, closedAt: string, expectedOpenAt: string | null): RoadClosureRow {
  return {
    id,
    road_name: `Road ${String(id)}`,
    road_type: 'NH',
    km_markers: null,
    department: 'PWD',
    division: null,
    area_slug: 'chamoli',
    area_name_en: 'Chamoli',
    status: 'closed',
    closed_at: closedAt,
    expected_open_at: expectedOpenAt,
    status_changed_at: closedAt,
  };
}

findByKey.mockResolvedValue(
  ok({
    mayRedistribute: true,
    lastSuccessAt: '2026-12-09 03:55:00',
    department: { en: 'PWD Uttarakhand' },
    url: 'https://mis.pwduk.in/pwd/roadClosure',
    attribution: 'PWD Uttarakhand',
  }),
);
findRowByKey.mockResolvedValue(ok({ id: 3 }));
listForDisplay.mockResolvedValue(
  ok({
    current: [
      row(1, '2026-12-08 22:00:00', null), // closed last night
      row(2, '2026-11-20 06:00:00', '2026-12-12 12:00:00'), // reopening estimate still ahead
      row(3, '2026-09-02 06:00:00', '2026-09-05 12:00:00'), // never updated since September
    ],
    recentlyReopened: [],
  }),
);

describe('listRoadClosures', () => {
  it('lists only roads closed now as closures, and the rest as older reports', async () => {
    const report = (await listRoadClosures(null, NOW))._unsafeUnwrap();

    // Apps released before 9 December 2026 show every entry in `closures` as closed now.
    expect(report.closures.map((closure) => closure.id)).toEqual([1, 2]);
    expect(report.olderReports.map((closure) => closure.id)).toEqual([3]);
    expect(report.olderReports[0]?.estimatePassed).toBe(true);
  });
});
