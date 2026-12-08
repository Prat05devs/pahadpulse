import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { ensureAndroidChannels } from './channels';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4, MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
  setNotificationChannelAsync: jest.fn(),
}));

const setChannel = jest.mocked(Notifications.setNotificationChannelAsync);

describe('ensureAndroidChannels', () => {
  it('creates every channel the server names, in the reader’s language', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await ensureAndroidChannels('hi');

    // The server's list is in backend/src/types/notification.ts. Android never shows a
    // notification whose channel is missing here.
    expect(setChannel.mock.calls.map(([id]) => id).sort()).toEqual([
      'alerts',
      'earthquakes',
      'fires',
      'roads',
      'trips',
      'warnings',
    ]);
    expect(setChannel).toHaveBeenCalledWith(
      'alerts',
      expect.objectContaining({ name: 'गंभीर चेतावनियाँ', importance: 5 })
    );
  });
});
