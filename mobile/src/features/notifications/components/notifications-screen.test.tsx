import { usePreferencesStore } from '@/stores';
import { fireEvent, renderWithProviders } from '@/test/utils';

import { useAlertNotifications } from '../hooks';
import { NotificationsScreen } from './notifications-screen';
import { TripBriefingCard } from './trip-briefing-card';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));
jest.mock('../hooks', () => ({ useAlertNotifications: jest.fn() }));
jest.mock('@/features/areas', () => ({
  useDistricts: () => ({
    data: [{ slug: 'chamoli', name: { en: 'Chamoli', hi: 'चमोली' } }],
  }),
}));

const enable = jest.fn();
const disable = jest.fn();

function notifications(enabled: boolean): void {
  jest
    .mocked(useAlertNotifications)
    .mockReturnValue({ enabled, permission: 'granted', busy: false, enable, disable });
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-08T10:00:00Z'), doNotFake: ['setImmediate'] });
  usePreferencesStore.getState().reset();
  usePreferencesStore.getState().setLanguage('en');
  enable.mockReset().mockResolvedValue({ enabled: true });
  disable.mockReset().mockResolvedValue(undefined);
  notifications(true);
});
afterEach(() => jest.useRealTimers());

describe('NotificationsScreen', () => {
  it('lets a reader turn one kind off and leaves the rest', async () => {
    const view = await renderWithProviders(<NotificationsScreen />);
    await fireEvent.press(view.getByLabelText(/^Highway closures/));
    expect(usePreferencesStore.getState().notificationTopics).toEqual([
      'warnings',
      'earthquakes',
      'fires',
    ]);
  });

  it('offers no switch for severe warnings', async () => {
    const view = await renderWithProviders(<NotificationsScreen />);
    expect(view.getByText('Severe and extreme warnings')).toBeTruthy();
    expect(view.queryByLabelText(/^Severe and extreme/)).toBeNull();
  });

  it('says what happens when no district is chosen, then limits to the chosen one', async () => {
    const view = await renderWithProviders(<NotificationsScreen />);
    await fireEvent.press(view.getByLabelText('Only my districts'));
    expect(view.getByText(/Until you do, you get notifications for all/)).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Chamoli'));
    expect(usePreferencesStore.getState()).toMatchObject({
      notificationScope: 'followed',
      savedDistricts: ['chamoli'],
    });
  });

  it('keeps the choices when notifications are off, but shows them as off', async () => {
    notifications(false);
    const view = await renderWithProviders(<NotificationsScreen />);
    const roads = view.getByLabelText(/^Highway closures/);
    expect(roads.props.accessibilityState).toEqual({ checked: false, disabled: true });
    await fireEvent.press(view.getByLabelText(/^Notifications/));
    expect(enable).toHaveBeenCalledTimes(1);
    expect(usePreferencesStore.getState().notificationTopics).toHaveLength(4);
  });
});

describe('TripBriefingCard', () => {
  const card = (
    <TripBriefingCard
      destination="kedarnath"
      name="Kedarnath"
      district="rudraprayag"
      date="2026-12-09"
    />
  );

  async function askFor6am(): Promise<void> {
    const view = await renderWithProviders(card);
    await fireEvent.press(view.getByLabelText(/^When do you leave/));
    await fireEvent.press(view.getAllByLabelText(/^6:00/)[0]!);
    await fireEvent.press(view.getByLabelText('Send me a briefing'));
  }

  it('saves the trip and turns notifications on if they were off', async () => {
    notifications(false);
    await askFor6am();

    expect(enable).toHaveBeenCalledTimes(1);
    expect(usePreferencesStore.getState().trips).toEqual([
      {
        destination: 'kedarnath',
        name: 'Kedarnath',
        district: 'rudraprayag',
        departsAt: '2026-12-09T00:30:00.000Z',
      },
    ]);
  });

  it('does not keep a briefing that cannot be sent', async () => {
    notifications(false);
    enable.mockResolvedValue({ enabled: false, reason: 'denied' });
    await askFor6am();
    expect(usePreferencesStore.getState().trips).toEqual([]);
  });
});
