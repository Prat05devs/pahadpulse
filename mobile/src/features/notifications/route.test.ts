import { notificationRoute } from './route';

describe('notificationRoute', () => {
  it.each([
    [
      { alertId: 42, url: '/alerts/42' },
      { pathname: '/alerts/[id]', params: { id: '42' } },
    ],
    [{ alertId: '42' }, { pathname: '/alerts/[id]', params: { id: '42' } }],
    [{ roadDistrict: 'chamoli' }, { pathname: '/roads', params: { district: 'chamoli' } }],
    [
      { tripTo: 'kedarnath', tripDate: '2026-12-09' },
      { pathname: '/trip-check', params: { to: 'kedarnath', date: '2026-12-09' } },
    ],
    [{ earthquakeId: 7 }, '/seismic'],
    [{ fireDistrict: 'pauri-garhwal' }, '/map'],
  ])('opens the screen for %j', (data, route) => {
    expect(notificationRoute(data)).toEqual(route);
  });

  it('opens nothing for data it cannot trust', () => {
    for (const data of [
      null,
      undefined,
      'alert',
      {},
      { url: '/settings' },
      { alertId: 0 },
      { alertId: -1 },
      { alertId: 1.5 },
      { alertId: 'alert-1' },
      { alertId: Number.MAX_SAFE_INTEGER + 1 },
      { roadDistrict: '../x' },
      { fireDistrict: '' },
      { tripTo: 'kedarnath' },
      { tripTo: 'kedarnath', tripDate: 'tomorrow' },
    ]) {
      expect(notificationRoute(data)).toBeNull();
    }
  });
});
