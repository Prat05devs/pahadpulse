import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Direct, not via the `@/i18n` barrel: that barrel imports this store, and the cycle leaves
// `deviceLanguage` undefined when a module enters through `@/i18n` first.
import { deviceLanguage } from '@/i18n/device-language';
import { STORAGE_KEYS } from '@/lib/storage';

/**
 * CLIENT state only - what this person has chosen.
 *
 * The rule that keeps this store small: if the API is the source of truth, it does NOT
 * belong here. Districts, alerts and readings live in TanStack Query, which already handles
 * caching, refetching and staleness. Duplicating server data into Zustand means two copies
 * that disagree the moment one refreshes.
 *
 * What belongs here is the handful of things the server has no opinion about: the language
 * the reader picked, the districts they follow, whether they want dark mode.
 */

export type Language = 'en' | 'hi';
export type ThemeMode = 'system' | 'light' | 'dark';

/** What a reader may switch on or off. Severe warnings are not here: everyone gets those. */
export const NOTIFICATION_TOPICS = ['warnings', 'roads', 'earthquakes', 'fires'] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

/** All of Uttarakhand, or only the districts the reader follows. */
export type NotificationScope = 'state' | 'followed';

/** A journey the reader asked to be briefed about before leaving. */
export type SavedTrip = {
  /** Guide place or district slug, as in `/trip-check?to=`. */
  destination: string;
  name: string;
  district: string;
  /** ISO instant. */
  departsAt: string;
};

type PreferencesState = {
  language: Language;
  themeMode: ThemeMode;
  /** District slugs the reader follows, in the order they added them. */
  savedDistricts: string[];
  /** Set once the intro has been dismissed, so it is never shown twice. */
  hasSeenIntro: boolean;
  /**
   * Whether this device asked to be told about new public warnings.
   *
   * The server holds the push token; this is the reader's choice, which has to survive a
   * launch before any network call is made - otherwise the switch flickers off on every
   * cold start while registration is in flight.
   */
  notificationsEnabled: boolean;
  notificationTopics: NotificationTopic[];
  notificationScope: NotificationScope;
  trips: SavedTrip[];

  setLanguage: (language: Language) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleSavedDistrict: (slug: string) => void;
  markIntroSeen: () => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  toggleNotificationTopic: (topic: NotificationTopic) => void;
  setNotificationScope: (scope: NotificationScope) => void;
  addTrip: (trip: SavedTrip) => void;
  removeTrip: (trip: SavedTrip) => void;
  reset: () => void;
};

const INITIAL = {
  /**
   * Seeded from the phone, not hardcoded to English: a reader whose device is set to Hindi
   * should not have to find a setting to read the app in Hindi. Only the first launch is
   * affected - once `setLanguage` runs, the persisted choice wins and the device is never
   * consulted again.
   */
  language: deviceLanguage() as Language,
  themeMode: 'system' as ThemeMode,
  savedDistricts: [] as string[],
  hasSeenIntro: false,
  notificationsEnabled: false,
  notificationTopics: [...NOTIFICATION_TOPICS] as NotificationTopic[],
  notificationScope: 'state' as NotificationScope,
  trips: [] as SavedTrip[],
};

export function isSameTrip(a: SavedTrip, b: SavedTrip): boolean {
  return a.destination === b.destination && a.departsAt === b.departsAt;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      ...INITIAL,

      setLanguage: (language) => set({ language }),

      setThemeMode: (themeMode) => set({ themeMode }),

      toggleSavedDistrict: (slug) =>
        set((state) => ({
          savedDistricts: state.savedDistricts.includes(slug)
            ? state.savedDistricts.filter((s) => s !== slug)
            : [...state.savedDistricts, slug],
        })),

      markIntroSeen: () => set({ hasSeenIntro: true }),

      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),

      toggleNotificationTopic: (topic) =>
        set((state) => ({
          notificationTopics: NOTIFICATION_TOPICS.filter(
            (candidate) =>
              state.notificationTopics.includes(candidate) !== (candidate === topic)
          ),
        })),

      setNotificationScope: (notificationScope) => set({ notificationScope }),

      addTrip: (trip) =>
        set((state) => ({
          trips: [...state.trips.filter((saved) => !isSameTrip(saved, trip)), trip].sort(
            (a, b) => a.departsAt.localeCompare(b.departsAt)
          ),
        })),

      removeTrip: (trip) =>
        set((state) => ({ trips: state.trips.filter((saved) => !isSameTrip(saved, trip)) })),

      reset: () => set(INITIAL),
    }),
    {
      name: STORAGE_KEYS.preferences,
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      /**
       * Only the data is persisted, never the actions. Without this the rehydrated object
       * would overwrite the live functions with whatever JSON.parse produced for them.
       */
      partialize: (state) => ({
        language: state.language,
        themeMode: state.themeMode,
        savedDistricts: state.savedDistricts,
        hasSeenIntro: state.hasSeenIntro,
        notificationsEnabled: state.notificationsEnabled,
        notificationTopics: state.notificationTopics,
        notificationScope: state.notificationScope,
        trips: state.trips,
      }),
    }
  )
);

/**
 * Atomic selectors.
 *
 * Subscribing with `usePreferencesStore()` re-renders a component on EVERY preference
 * change - a district card would repaint because the theme changed. Exporting one selector
 * per field makes the narrow subscription the easy thing to reach for.
 *
 * Each is a stable module-level reference, so it never re-subscribes on re-render.
 */
export const selectLanguage = (s: PreferencesState) => s.language;
export const selectThemeMode = (s: PreferencesState) => s.themeMode;
export const selectSavedDistricts = (s: PreferencesState) => s.savedDistricts;
export const selectHasSeenIntro = (s: PreferencesState) => s.hasSeenIntro;

export const useLanguage = () => usePreferencesStore(selectLanguage);
export const useThemeMode = () => usePreferencesStore(selectThemeMode);
export const useSavedDistricts = () => usePreferencesStore(selectSavedDistricts);
export const useHasSeenIntro = () => usePreferencesStore(selectHasSeenIntro);

/**
 * Whether the persisted preferences have been read back from storage.
 *
 * Until they have, `hasSeenIntro` is its initial `false` for EVERY reader - acting on it
 * before hydration would show the welcome to someone who dismissed it a year ago.
 */
export function usePreferencesHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => usePreferencesStore.persist.onFinishHydration(onChange),
    () => usePreferencesStore.persist.hasHydrated()
  );
}

/**
 * Whether one district is followed.
 *
 * Returns a boolean rather than the array so a card re-renders only when ITS OWN saved state
 * changes, not when any other district is added or removed.
 */
export const useIsDistrictSaved = (slug: string) =>
  usePreferencesStore((s) => s.savedDistricts.includes(slug));
