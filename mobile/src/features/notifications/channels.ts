import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { translate, type TranslationKey } from '@/i18n';
import type { Language } from '@/stores';

const { AndroidImportance } = Notifications;

/**
 * Android's own per-kind switches, listed under the app in system settings.
 *
 * The ids are a contract with the server: Android silently drops a notification that names a
 * channel the phone does not have, so every id the server sends must be created here.
 * `alerts` is the one older versions made, and stays the channel for severe warnings.
 */
const CHANNELS: {
  id: string;
  name: TranslationKey;
  importance: Notifications.AndroidImportance;
}[] = [
  { id: 'alerts', name: 'notify.channel.alerts', importance: AndroidImportance.MAX },
  { id: 'warnings', name: 'notify.channel.warnings', importance: AndroidImportance.HIGH },
  { id: 'trips', name: 'notify.channel.trips', importance: AndroidImportance.HIGH },
  { id: 'earthquakes', name: 'notify.channel.earthquakes', importance: AndroidImportance.HIGH },
  { id: 'roads', name: 'notify.channel.roads', importance: AndroidImportance.DEFAULT },
  { id: 'fires', name: 'notify.channel.fires', importance: AndroidImportance.DEFAULT },
];

/**
 * Must run before a token is requested. Creating a channel that exists only renames it, so a
 * reader who changes language sees the new names, and any change they made in system settings
 * is kept.
 */
export async function ensureAndroidChannels(language: Language): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Promise.all(
    CHANNELS.map(({ id, name, importance }) =>
      Notifications.setNotificationChannelAsync(id, {
        name: translate(language, name),
        importance,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        ...(id === 'alerts' ? { vibrationPattern: [0, 250, 250, 250] } : {}),
      })
    )
  );
}
