import type { SavedTrip } from '@/stores';

import { departureTimes, isOnDate } from './departures';
import { registrationInput, type NotificationChoices } from './payload';

const NOW = new Date('2026-12-08T10:00:00Z'); // 3:30 pm in India

function trip(departsAt: string, destination = 'kedarnath'): SavedTrip {
  return { destination, name: 'Kedarnath', district: 'rudraprayag', departsAt };
}

function choices(overrides: Partial<NotificationChoices> = {}): NotificationChoices {
  return {
    language: 'en',
    notificationTopics: ['warnings', 'roads'],
    notificationScope: 'state',
    savedDistricts: ['dehradun', 'chamoli'],
    trips: [],
    ...overrides,
  };
}

describe('registrationInput', () => {
  it('asks for all of Uttarakhand unless the reader limits it', () => {
    expect(registrationInput('t', choices(), NOW).preferences).toEqual({
      topics: ['warnings', 'roads'],
      districts: null,
    });
  });

  it('sends the followed districts when limited to them, in a stable order', () => {
    const limited = choices({ notificationScope: 'followed' });
    expect(registrationInput('t', limited, NOW).preferences.districts).toEqual([
      'chamoli',
      'dehradun',
    ]);
  });

  it('never turns an empty list of districts into silence', () => {
    const none = choices({ notificationScope: 'followed', savedDistricts: [] });
    expect(registrationInput('t', none, NOW).preferences.districts).toBeNull();
  });

  it('sends a trip until a day after it leaves, without its display name', () => {
    const trips = [trip('2026-12-07T09:30:00.000Z'), trip('2026-12-07T10:30:00.000Z')];
    expect(registrationInput('t', choices({ trips }), NOW).trips).toEqual([
      {
        destination: 'kedarnath',
        district: 'rudraprayag',
        departsAt: '2026-12-07T10:30:00.000Z',
      },
    ]);
  });

  it('sends no more trips than the server keeps', () => {
    const trips = Array.from({ length: 8 }, (_, day) =>
      trip(`2026-12-${String(10 + day)}T00:30:00.000Z`)
    );
    expect(registrationInput('t', choices({ trips }), NOW).trips).toHaveLength(5);
  });
});

describe('departureTimes', () => {
  it('offers whole Indian hours that leave time for the briefing', () => {
    const today = departureTimes('2026-12-08', NOW);
    expect(today[0]).toBe('2026-12-08T12:30:00.000Z'); // 6 pm: 5:30 pm is the earliest
    expect(today).toHaveLength(6);
    expect(departureTimes('2026-12-09', NOW)).toHaveLength(24);
    expect(departureTimes('2026-12-07', NOW)).toEqual([]);
  });

  it('places an instant on its Indian date', () => {
    expect(isOnDate('2026-12-08T18:30:00.000Z', '2026-12-09')).toBe(true);
    expect(isOnDate('2026-12-08T18:30:00.000Z', '2026-12-08')).toBe(false);
  });
});
