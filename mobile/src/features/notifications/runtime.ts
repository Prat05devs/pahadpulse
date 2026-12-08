import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import type { Language } from '@/stores';

import { ensureAndroidChannels } from './channels';

export type PermissionState = 'unknown' | 'granted' | 'denied' | 'unavailable';

export type NotificationTokenResult =
  { status: 'token'; token: string } | { status: 'denied' | 'unavailable' | 'configuration' };

const TOKEN_TIMEOUT_MS = 15_000;

export function notificationProjectId(): string | undefined {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants.easConfig as { projectId?: string } | undefined)?.projectId
  );
}

export async function readPermissionState(): Promise<PermissionState> {
  if (!Device.isDevice) return 'unavailable';
  const status = await Notifications.getPermissionsAsync();
  if (status.granted) return 'granted';
  return status.canAskAgain ? 'unknown' : 'denied';
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Push token request timed out.')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * Returns a token or an expected reason why this build cannot have one.
 *
 * Missing EAS configuration is separate from a denied OS permission: directing a reader to
 * Settings cannot repair a build that was never linked to an Expo project.
 */
export async function obtainNotificationToken(
  language: Language,
  { askPermission = true }: { askPermission?: boolean } = {}
): Promise<NotificationTokenResult> {
  if (!Device.isDevice) return { status: 'unavailable' };

  await ensureAndroidChannels(language);

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && askPermission && current.canAskAgain) {
    granted = (await Notifications.requestPermissionsAsync()).granted;
  }
  if (!granted) return { status: 'denied' };

  const projectId = notificationProjectId();
  if (projectId === undefined) return { status: 'configuration' };

  const token = await withTimeout(
    Notifications.getExpoPushTokenAsync({ projectId }),
    TOKEN_TIMEOUT_MS
  );
  return { status: 'token', token: token.data };
}
