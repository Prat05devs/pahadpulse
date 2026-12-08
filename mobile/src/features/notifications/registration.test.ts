import { secureStorage, storage } from '@/lib/storage';

import {
  registerNotificationDevice,
  unregisterRememberedNotificationDevices,
} from './registration';
import { registerDevice, unregisterDevice, type RegisterDeviceInput } from './services';

jest.mock('@/lib/storage', () => ({
  STORAGE_KEYS: {
    notificationToken: 'notification-token',
    notificationTokensPendingRemoval: 'notification-pending',
    notificationRegistration: 'notification-registration',
  },
  storage: { get: jest.fn(), set: jest.fn(), remove: jest.fn() },
  secureStorage: { get: jest.fn(), set: jest.fn(), remove: jest.fn() },
}));

jest.mock('./services', () => ({
  registerDevice: jest.fn(),
  unregisterDevice: jest.fn(),
}));

const mockStored = new Map<string, string>();
const mockRegisterDevice = jest.mocked(registerDevice);
const mockUnregisterDevice = jest.mocked(unregisterDevice);

function input(overrides: Partial<RegisterDeviceInput> = {}): RegisterDeviceInput {
  return {
    token: 'ExpoPushToken[new]',
    platform: 'android',
    language: 'en',
    preferences: { topics: ['roads'], districts: null },
    trips: [],
    ...overrides,
  };
}

beforeEach(() => {
  mockStored.clear();
  for (const tier of [storage, secureStorage]) {
    jest.mocked(tier.get).mockImplementation(async (key) => mockStored.get(key) ?? null);
    jest.mocked(tier.set).mockImplementation(async (key, value) => {
      mockStored.set(key, value);
    });
    jest.mocked(tier.remove).mockImplementation(async (key) => {
      mockStored.delete(key);
    });
  }
  mockRegisterDevice.mockReset().mockResolvedValue(undefined);
  mockUnregisterDevice.mockReset().mockResolvedValue(undefined);
});

describe('notification registration persistence', () => {
  it('remembers a successfully registered token', async () => {
    await registerNotificationDevice(input());

    expect(mockRegisterDevice).toHaveBeenCalledWith(input());
    expect(mockStored.get('notification-token')).toBe('ExpoPushToken[new]');
  });

  it('registers a rotated token before retiring the old one', async () => {
    mockStored.set('notification-token', 'ExpoPushToken[old]');

    await registerNotificationDevice(input());

    expect(mockRegisterDevice.mock.invocationCallOrder[0]).toBeLessThan(
      mockUnregisterDevice.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER
    );
    expect(mockUnregisterDevice).toHaveBeenCalledWith('ExpoPushToken[old]');
    expect(mockStored.get('notification-token')).toBe('ExpoPushToken[new]');
    expect(mockStored.has('notification-pending')).toBe(false);
  });

  it('keeps a failed unsubscribe for the next attempt', async () => {
    mockStored.set('notification-token', 'ExpoPushToken[current]');
    mockUnregisterDevice.mockRejectedValueOnce(new Error('offline'));

    await unregisterRememberedNotificationDevices();

    expect(mockStored.get('notification-token')).toBe('ExpoPushToken[current]');
    expect(JSON.parse(mockStored.get('notification-pending') ?? '[]')).toEqual([
      'ExpoPushToken[current]',
    ]);

    await unregisterRememberedNotificationDevices();

    expect(mockUnregisterDevice).toHaveBeenCalledTimes(2);
    expect(mockStored.has('notification-token')).toBe(false);
    expect(mockStored.has('notification-pending')).toBe(false);
  });

  it('keeps a token registered again after a failed unsubscribe', async () => {
    mockStored.set('notification-token', 'ExpoPushToken[new]');
    mockUnregisterDevice.mockRejectedValueOnce(new Error('offline'));
    await unregisterRememberedNotificationDevices();

    await registerNotificationDevice(input(), { force: true });

    expect(mockUnregisterDevice).toHaveBeenCalledTimes(1);
    expect(mockStored.has('notification-pending')).toBe(false);
  });
});

describe('when a registration is sent again', () => {
  beforeEach(async () => {
    jest.useFakeTimers({ now: new Date('2026-12-08T10:00:00Z') });
    await registerNotificationDevice(input());
    mockRegisterDevice.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('is not, while nothing has changed', async () => {
    await registerNotificationDevice(input());
    expect(mockRegisterDevice).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<RegisterDeviceInput>]>([
    ['a choice changes', { preferences: { topics: [], districts: ['chamoli'] } }],
    ['the language changes', { language: 'hi' }],
    ['the phone issues a new token', { token: 'ExpoPushToken[rotated]' }],
  ])('is when %s', async (_case, change) => {
    await registerNotificationDevice(input(change));
    expect(mockRegisterDevice).toHaveBeenCalledTimes(1);
  });

  it('is once a day, and whenever the reader asks', async () => {
    await registerNotificationDevice(input(), { force: true });
    expect(mockRegisterDevice).toHaveBeenCalledTimes(1);

    jest.setSystemTime(new Date('2026-12-09T10:00:01Z'));
    await registerNotificationDevice(input());
    expect(mockRegisterDevice).toHaveBeenCalledTimes(2);
  });

  it('is after a failure, and after being switched off', async () => {
    const changed = input({ language: 'hi' });
    mockRegisterDevice.mockRejectedValueOnce(new Error('offline'));
    await expect(registerNotificationDevice(changed)).rejects.toThrow('offline');
    await registerNotificationDevice(changed);
    expect(mockRegisterDevice).toHaveBeenCalledTimes(2);

    await unregisterRememberedNotificationDevices();
    await registerNotificationDevice(changed);
    expect(mockRegisterDevice).toHaveBeenCalledTimes(3);
  });
});
