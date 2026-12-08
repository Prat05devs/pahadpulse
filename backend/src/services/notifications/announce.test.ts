import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { err, ok } from 'neverthrow';

import type {
  DistrictName,
  DueTripRow,
  NewNotification,
  UnannouncedClosureRow,
  UnannouncedEarthquakeRow,
  UnannouncedFireRow,
  UnannouncedWarningRow,
} from '../../models/notification.model.js';
import type { INotificationRepository } from '../../repositories/notification.repository.js';
import type { IUnannouncedRepository } from '../../repositories/unannounced.repository.js';
import { ERRORS } from '../../utils/errors.js';

const enqueue = jest.fn<INotificationRepository['enqueue']>();
const unannounced: jest.Mocked<IUnannouncedRepository> = {
  listWarnings: jest.fn(),
  listEarthquakes: jest.fn(),
  listHighwayClosures: jest.fn(),
  listFireDistricts: jest.fn(),
  listDueTrips: jest.fn(),
};
const travelCheck = jest.fn<() => Promise<unknown>>();
const getFeedHealth = jest.fn<() => Promise<unknown>>();

jest.unstable_mockModule('../../repositories/notification.repository.js', () => ({
  NotificationRepository: { enqueue },
}));
jest.unstable_mockModule('../../repositories/unannounced.repository.js', () => ({
  UnannouncedRepository: unannounced,
}));
jest.unstable_mockModule('../assistant/resolvers/travel.js', () => ({ travelCheck }));
jest.unstable_mockModule('../../controllers/source.controller.js', () => ({ getFeedHealth }));

const { announceEvents, announceTrips, announceWarnings } = await import('./announce.js');

const NOW = new Date('2026-12-08T15:00:00Z');

const chamoli: DistrictName = { id: 3, slug: 'chamoli', name_en: 'Chamoli', name_hi: 'चमोली' };
const almora: DistrictName = { id: 1, slug: 'almora', name_en: 'Almora', name_hi: null };
const rudraprayag: DistrictName = {
  id: 9,
  slug: 'rudraprayag',
  name_en: 'Rudraprayag',
  name_hi: 'रुद्रप्रयाग',
};

function warning(overrides: Partial<UnannouncedWarningRow> = {}): UnannouncedWarningRow {
  return {
    id: 12,
    headline: 'Heavy rainfall expected in the next 3 hours',
    authority: 'IMD Dehradun',
    severity: 'severe',
    expires_at: '2026-12-08 18:00:00',
    districts: [chamoli, rudraprayag],
    ...overrides,
  };
}

function earthquake(overrides: Partial<UnannouncedEarthquakeRow> = {}): UnannouncedEarthquakeRow {
  return {
    id: 5,
    magnitude: '4.30',
    depth_km: '10.00',
    place: '12 km NE of Uttarkashi, India',
    occurred_at: '2026-12-08 14:30:00',
    ...overrides,
  };
}

function closure(overrides: Partial<UnannouncedClosureRow> = {}): UnannouncedClosureRow {
  return {
    id: 40,
    road_name: 'Rishikesh Badrinath Road.:',
    km_markers: '412',
    closed_at: '2026-12-08 14:00:00',
    district: chamoli,
    ...overrides,
  };
}

const fire: UnannouncedFireRow = { latest_id: 77, detections: 3, district: almora };

const trip: DueTripRow = {
  destination: 'kedarnath',
  // 5:30 am on the 9th in India.
  departs_at: '2026-12-09 00:00:00',
  district: rudraprayag,
};

function queued(): NewNotification[] {
  return enqueue.mock.calls.map(([notification]) => notification);
}

function only(): NewNotification {
  const [first, ...rest] = queued();
  if (first === undefined || rest.length > 0) throw new Error('expected exactly one notification');
  return first;
}

beforeEach(() => {
  jest.resetAllMocks();
  enqueue.mockResolvedValue(ok(true));
  unannounced.listWarnings.mockResolvedValue(ok([]));
  unannounced.listEarthquakes.mockResolvedValue(ok([]));
  unannounced.listHighwayClosures.mockResolvedValue(ok([]));
  unannounced.listFireDistricts.mockResolvedValue(ok([]));
  unannounced.listDueTrips.mockResolvedValue(ok([]));
  getFeedHealth.mockResolvedValue(
    ok({ status: 'ok', feeds: [{ key: 'sachet-ndma', status: 'ok' }] }),
  );
  travelCheck.mockResolvedValue(
    ok({
      status: 'ok',
      facts: [],
      slots: {
        alerts: { en: 'none active', hi: 'कोई सक्रिय नहीं' },
        weather: { en: '4°C, clear', hi: '4°C, साफ़' },
        roads: { en: '1 closure currently reported to PWD', hi: 'PWD को अभी 1 बंद सड़क दर्ज' },
      },
    }),
  );
});

describe('who a warning reaches', () => {
  it.each([
    ['extreme', 'everyone', 'alerts'],
    ['severe', 'area', 'alerts'],
    ['moderate', 'topic', 'warnings'],
    ['minor', 'topic', 'warnings'],
    ['unknown', 'topic', 'warnings'],
  ])('%s goes to %s on the %s channel', async (severity, reach, channel) => {
    unannounced.listWarnings.mockResolvedValue(ok([warning({ severity })]));
    await announceWarnings(NOW);
    expect(only()).toMatchObject({ reach, channel, topic: 'warnings', areaIds: [3, 9] });
  });

  it('is sent in order of severity', async () => {
    unannounced.listWarnings.mockResolvedValue(
      ok(['moderate', 'extreme', 'severe'].map((severity, id) => warning({ id, severity }))),
    );
    await announceWarnings(NOW);
    const ranks = Object.fromEntries(queued().map((n) => [n.channel + n.reach, n.rank]));
    expect(ranks.alertseveryone).toBeLessThan(ranks.alertsarea ?? -1);
    expect(ranks.alertsarea).toBeLessThan(ranks.warningstopic ?? -1);
  });

  it('covers the whole state when no district is named', async () => {
    unannounced.listWarnings.mockResolvedValue(ok([warning({ districts: [] })]));
    await announceWarnings(NOW);
    expect(only().areaIds).toEqual([]);
    expect(only().title.en).toBe('Severe warning · Uttarakhand');
  });
});

describe('what a warning says', () => {
  it('keeps the authority’s headline, says who issued it and names the districts', async () => {
    unannounced.listWarnings.mockResolvedValue(ok([warning()]));
    await announceWarnings(NOW);
    expect(only()).toMatchObject({
      dedupeKey: 'warning:12',
      title: {
        en: 'Severe warning · Chamoli, Rudraprayag',
        hi: 'गंभीर चेतावनी · चमोली, रुद्रप्रयाग',
      },
      body: {
        en: 'Heavy rainfall expected in the next 3 hours\nIssued by IMD Dehradun',
        hi: 'Heavy rainfall expected in the next 3 hours\nजारीकर्ता: IMD Dehradun',
      },
      data: { alertId: 12 },
    });
  });

  it('stops being sent when the warning itself expires', async () => {
    unannounced.listWarnings.mockResolvedValue(
      ok([warning(), warning({ id: 13, expires_at: null })]),
    );
    await announceWarnings(NOW);
    expect(queued().map((n) => n.expiresAt)).toEqual([
      '2026-12-08 18:00:00',
      '2026-12-08 18:00:00', // three hours from now, when the source gives no expiry
    ]);
  });

  it('keeps a very long headline inside the size phones accept', async () => {
    unannounced.listWarnings.mockResolvedValue(
      ok([warning({ headline: 'भारी वर्षा '.repeat(200) })]),
    );
    await announceWarnings(NOW);
    expect(Buffer.byteLength(only().body.hi)).toBeLessThan(2_000);
    expect(only().body.hi).toContain('…\nजारीकर्ता');
  });
});

describe('earthquakes', () => {
  it('tells everyone about a strong one and only those who chose it about a lighter one', async () => {
    unannounced.listEarthquakes.mockResolvedValue(
      ok([earthquake(), earthquake({ id: 6, magnitude: '5.00' })]),
    );
    await announceEvents(NOW);
    expect(queued().map((n) => n.reach)).toEqual(['topic', 'everyone']);
  });

  it('reports the event with the source’s own place and no claim about damage', async () => {
    unannounced.listEarthquakes.mockResolvedValue(ok([earthquake()]));
    await announceEvents(NOW);
    expect(only().title.en).toBe('Magnitude 4.3 earthquake');
    expect(only().body.en).toContain('12 km NE of Uttarkashi, India');
    expect(only().body.en).toContain('10 km deep');
    expect(only().body.en).toContain('may be revised');
  });
});

describe('highway closures', () => {
  it('sends one notification per district, however many roads closed', async () => {
    unannounced.listHighwayClosures.mockResolvedValue(
      ok([
        closure(),
        closure({ id: 41, road_name: 'Karnaprayag Gwaldam', km_markers: null }),
        closure({ id: 39, road_name: 'Joshimath Malari' }),
        closure({ id: 42, district: almora }),
      ]),
    );
    await announceEvents(NOW);

    expect(queued().map((n) => n.dedupeKey)).toEqual(['roads:3:41', 'roads:1:42']);
    expect(queued()[0]).toMatchObject({ reach: 'topic', topic: 'roads', areaIds: [3] });
    expect(queued()[0]?.title.en).toBe('3 highways reported closed · Chamoli');
    expect(queued()[0]?.body.en).toContain(
      'Rishikesh Badrinath Road (km 412); Karnaprayag Gwaldam and 1 more.',
    );
  });

  it('names PWD and never says the road is safe or open', async () => {
    unannounced.listHighwayClosures.mockResolvedValue(ok([closure()]));
    await announceEvents(NOW);
    expect(only().title.en).toBe('Highway reported closed · Chamoli');
    expect(only().body.en).toContain('Reported to PWD Uttarakhand');
    expect(only().body.en).not.toMatch(/\b(open|safe)\b/i);
  });
});

describe('fire detections', () => {
  it('says what was seen and that it is not confirmed (WLD-2)', async () => {
    unannounced.listFireDistricts.mockResolvedValue(ok([fire]));
    await announceEvents(NOW);
    expect(only()).toMatchObject({ topic: 'fires', reach: 'topic', areaIds: [1] });
    expect(only().title).toEqual({
      en: 'Satellite fire detection · Almora',
      hi: 'उपग्रह से आग का संकेत · Almora', // no Hindi name stored
    });
    expect(only().body.en).toContain('3 heat signatures');
    expect(only().body.en).toContain('not confirmed on the ground');
  });
});

describe('one source failing', () => {
  it('does not silence the others', async () => {
    unannounced.listEarthquakes.mockResolvedValue(err(ERRORS.DATABASE_ERROR));
    unannounced.listHighwayClosures.mockResolvedValue(ok([closure()]));
    const result = await announceEvents(NOW);

    expect(only().topic).toBe('roads');
    expect(result.isErr()).toBe(true);
  });
});

describe('trip briefings', () => {
  beforeEach(() => {
    unannounced.listDueTrips.mockResolvedValue(ok([trip]));
  });

  it('goes to that departure with current signals, and opens the check for that day', async () => {
    await announceTrips(NOW);
    expect(only()).toMatchObject({
      reach: 'trip',
      trip: { destination: 'kedarnath', departsAt: '2026-12-09 00:00:00' },
      areaIds: [9],
      data: { tripTo: 'kedarnath', tripDate: '2026-12-09' },
      expiresAt: '2026-12-09 00:00:00',
    });
    expect(only().title.en).toBe('Before you leave for Kedarnath');
    expect(only().body.en).toContain('Warnings: none active.');
    expect(only().body.en).toContain('Roads: 1 closure currently reported to PWD.');
  });

  it('never says "none active" when the warning feed has stopped', async () => {
    getFeedHealth.mockResolvedValue(
      ok({ status: 'late', feeds: [{ key: 'sachet-ndma', status: 'late' }] }),
    );
    await announceTrips(NOW);
    expect(only().body.en).toContain('Warnings: could not be checked just now.');
    expect(only().body.en).not.toContain('none active');
  });

  it('is left for the next pass when the signals cannot be read', async () => {
    travelCheck.mockResolvedValue(err(ERRORS.DATABASE_ERROR));
    expect((await announceTrips(NOW)).isErr()).toBe(true);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
