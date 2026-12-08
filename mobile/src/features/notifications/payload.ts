import { Platform } from 'react-native';

import type { Language, NotificationScope, NotificationTopic, SavedTrip } from '@/stores';

import type { RegisterDeviceInput } from './services';

/** The server keeps no more than this for one phone. */
export const MAX_TRIPS = 5;

/** A trip still matters for a day after leaving: warnings for that district keep coming. */
const TRIP_KEPT_MS = 24 * 60 * 60 * 1000;

export interface NotificationChoices {
  language: Language;
  notificationTopics: NotificationTopic[];
  notificationScope: NotificationScope;
  savedDistricts: string[];
  trips: SavedTrip[];
}

export function currentTrips(trips: readonly SavedTrip[], now: Date = new Date()): SavedTrip[] {
  return trips
    .filter((trip) => Date.parse(trip.departsAt) + TRIP_KEPT_MS > now.getTime())
    .slice(0, MAX_TRIPS);
}

/** The whole of what this phone asks for. Sorted, so reordering a list is not a change. */
export function registrationInput(
  token: string,
  choices: NotificationChoices,
  now: Date = new Date()
): RegisterDeviceInput {
  const followsSome =
    choices.notificationScope === 'followed' && choices.savedDistricts.length > 0;
  return {
    token,
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    language: choices.language,
    preferences: {
      topics: choices.notificationTopics,
      districts: followsSome ? [...choices.savedDistricts].sort() : null,
    },
    trips: currentTrips(choices.trips, now).map(({ destination, district, departsAt }) => ({
      destination,
      district,
      departsAt,
    })),
  };
}
