import { translate } from '@/i18n';

import {
  closureCounts,
  durationSince,
  isLongClosure,
  roadTypeLabel,
  splitClosures,
  unavailableMessage,
} from './closures';
import type { RoadClosure, RoadClosuresReport } from './schemas';

const t = (key: Parameters<typeof translate>[1]) => translate('en', key);

const closure = (overrides: Partial<RoadClosure>): RoadClosure => ({
  id: 1,
  roadName: 'Tarikhet to Pipali Motor Road',
  roadType: 'VR',
  kmMarkers: '7',
  department: 'PMGSY',
  division: 'PMGSY',
  district: { slug: 'almora', name: 'Almora' },
  status: 'closed',
  closedAt: '2026-09-26T03:28:00.000Z',
  expectedOpenAt: '2026-09-26T12:28:00.000Z',
  estimatePassed: false,
  statusSeenAt: '2026-09-26T03:30:00.000Z',
  ...overrides,
});

const report = (overrides: Partial<RoadClosuresReport>): RoadClosuresReport => ({
  available: true,
  unavailableReason: null,
  checkedAt: '2026-09-26T04:29:14.000Z',
  closures: [],
  olderReports: [],
  recentlyReopened: [],
  source: {
    department: 'PWD',
    url: 'https://mis.pwduk.in/pwd/roadClosure',
    attribution: 'PWD',
  },
  ...overrides,
});

describe('road closure presentation', () => {
  it('spells out road classes', () => {
    expect(roadTypeLabel('NH', t)).toBe('National highway');
    expect(roadTypeLabel('VR', t)).toBe('Village road');
    expect(roadTypeLabel(null, t)).toBe('Road');
    expect(roadTypeLabel('XYZ', t)).toBe('XYZ');
  });

  it('describes how long a road has been closed', () => {
    const now = new Date('2026-09-26T06:00:00Z');
    expect(durationSince('2026-09-26T05:15:00Z', now)).toBe('45 min');
    expect(durationSince('2026-09-26T03:00:00Z', now)).toBe('3 h');
    expect(durationSince('2026-09-20T06:00:00Z', now)).toBe('6 d');
  });

  it('gives every unavailable reason a next step, never "no closures"', () => {
    const reasons = ['not_permitted', 'stale', 'never_checked'] as const;
    const messages = [
      ...reasons.map((reason) =>
        unavailableMessage(report({ available: false, unavailableReason: reason }))
      ),
      unavailableMessage(null),
    ];
    for (const message of messages) {
      expect(t(message.body)).toMatch(/1364/);
      expect(`${t(message.title)} ${t(message.body)}`).not.toMatch(/no (road )?closures/i);
    }
  });

  it('counts closures for the summary tiles', () => {
    const counts = closureCounts(
      report({
        closures: [
          closure({ status: 'closed', roadType: 'NH' }),
          closure({ id: 2, status: 'partially_closed' }),
          closure({ id: 3, status: 'partially_opened', roadType: 'SH' }),
        ],
        recentlyReopened: [closure({ id: 4, status: 'open' })],
      })
    );
    expect(counts).toEqual({
      closed: 2,
      partiallyOpen: 1,
      highways: 2,
      reopened: 1,
      outdated: 0,
    });
  });

  it('keeps old reports PWD never updated out of "closed now", without dropping them', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const old = '2026-10-03T04:38:00.000Z';
    const listed = report({
      closures: [
        closure({ id: 1, closedAt: '2026-12-05T04:00:00.000Z', estimatePassed: true }),
        closure({ id: 2, closedAt: old, expectedOpenAt: '2026-12-31T00:00:00.000Z' }),
        closure({ id: 3, closedAt: old, estimatePassed: true, roadType: 'NH' }),
        closure({ id: 4, closedAt: old, expectedOpenAt: null }),
      ],
    });
    const { current, outdated } = splitClosures(listed, now);
    expect(current.map((c) => c.id)).toEqual([1, 2]);
    expect(outdated.map((c) => c.id)).toEqual([3, 4]);
    expect(closureCounts(listed, now)).toMatchObject({ closed: 2, highways: 0, outdated: 2 });
  });
  it('reads older reports from their own list, as the API has sent them since 9 December 2026', () => {
    const now = new Date('2026-12-08T12:00:00Z');
    const old = '2026-10-03T04:38:00.000Z';
    const { current, outdated } = splitClosures(
      report({
        closures: [closure({ id: 1, closedAt: '2026-12-05T04:00:00.000Z' })],
        olderReports: [closure({ id: 3, closedAt: old, estimatePassed: true })],
      }),
      now
    );
    expect(current.map((c) => c.id)).toEqual([1]);
    expect(outdated.map((c) => c.id)).toEqual([3]);
  });

  it('calls a months-old closure with a reopening date ahead a long closure, not a recent one', () => {
    const now = new Date('2026-12-09T04:00:00Z');
    const long = closure({
      closedAt: '2026-09-07T06:36:00.000Z',
      expectedOpenAt: '2026-12-31T00:00:00.000Z',
    });
    expect(splitClosures(report({ closures: [long] }), now).current).toHaveLength(1);
    expect(isLongClosure(long, now)).toBe(true);
    expect(isLongClosure(closure({ closedAt: '2026-12-08T16:30:00.000Z' }), now)).toBe(false);
  });
});
