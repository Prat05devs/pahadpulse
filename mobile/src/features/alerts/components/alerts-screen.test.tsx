import * as roadServices from '@/features/roads/services';
import type { RoadClosuresReport } from '@/features/roads/schemas';
import { fireEvent, renderWithProviders } from '@/test/utils';

import * as alertServices from '../services';
import { AlertsScreen } from './alerts-screen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../services', () => ({
  ...jest.requireActual('../services'),
  fetchActiveAlerts: jest.fn(),
}));
jest.mock('@/features/roads/services', () => ({
  ...jest.requireActual('@/features/roads/services'),
  fetchRoadClosures: jest.fn(),
}));

const fetchActiveAlerts = alertServices.fetchActiveAlerts as jest.MockedFunction<
  typeof alertServices.fetchActiveAlerts
>;
const fetchRoadClosures = roadServices.fetchRoadClosures as jest.MockedFunction<
  typeof roadServices.fetchRoadClosures
>;

const report: RoadClosuresReport = {
  available: true,
  unavailableReason: null,
  checkedAt: '2026-12-08T13:46:32.000Z',
  closures: [
    {
      id: 1,
      roadName: 'Dhapa bend Milam Baj motor road',
      roadType: 'VR',
      kmMarkers: '2',
      department: 'PMGSY',
      division: 'PMGSY',
      district: { slug: 'pithoragarh', name: 'Pithoragarh' },
      status: 'closed',
      closedAt: '2026-11-05T00:23:00.000Z',
      expectedOpenAt: '2099-01-01T00:00:00.000Z',
      estimatePassed: false,
      statusSeenAt: '2026-11-09T10:39:13.000Z',
    },
  ],
  olderReports: [],
  recentlyReopened: [],
  source: {
    department: 'Public Works Department',
    url: 'https://mis.pwduk.in/pwd/roadClosure',
    attribution: 'PWD Uttarakhand',
  },
};

describe('AlertsScreen road filter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchActiveAlerts.mockResolvedValue([]);
    fetchRoadClosures.mockResolvedValue(report);
  });

  it('lists PWD closures even when no road warning is in force', async () => {
    const screen = await renderWithProviders(<AlertsScreen />);
    expect(await screen.findByText('No active alerts')).toBeTruthy();
    expect(fetchRoadClosures).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Road'));

    expect(await screen.findByText('Dhapa bend Milam Baj motor road')).toBeTruthy();
    expect(screen.queryByText('No Road alerts')).toBeNull();
  });

  it('says closures could not be loaded rather than implying roads are open', async () => {
    fetchRoadClosures.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<AlertsScreen />);
    fireEvent.press(await screen.findByText('Road'));

    expect(await screen.findByText('Road closures could not be loaded')).toBeTruthy();
  });
});
