import { z } from 'zod';

import { secureStorage, storage, STORAGE_KEYS } from '@/lib/storage';

import { registerDevice, unregisterDevice, type RegisterDeviceInput } from './services';

/**
 * How long an unchanged registration stands before it is sent again. The app is opened far
 * more often than choices change, and a daily refresh is enough to repair a lost row.
 */
const RESEND_AFTER_MS = 24 * 60 * 60 * 1000;

const LastRegistrationSchema = z.object({ choices: z.string(), sentAt: z.number() });

let mutationQueue: Promise<void> = Promise.resolve();
let preferenceTransitions = 0;

function enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
  const next = mutationQueue.then(operation, operation);
  mutationQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/** Prevents lifecycle reconciliation from racing an explicit Settings/Welcome choice. */
export async function runNotificationPreferenceTransition<T>(
  operation: () => Promise<T>
): Promise<T> {
  preferenceTransitions += 1;
  try {
    return await operation();
  } finally {
    preferenceTransitions -= 1;
  }
}

export function isNotificationPreferenceTransitioning(): boolean {
  return preferenceTransitions > 0;
}

function uniqueTokens(tokens: readonly (string | null)[]): string[] {
  return [
    ...new Set(tokens.filter((token): token is string => token !== null && token.length > 0)),
  ];
}

async function pendingTokens(): Promise<string[]> {
  const raw = await secureStorage.get(STORAGE_KEYS.notificationTokensPendingRemoval);
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return uniqueTokens(parsed.map((token) => (typeof token === 'string' ? token : null)));
  } catch {
    return [];
  }
}

async function writePendingTokens(tokens: readonly string[]): Promise<void> {
  const unique = uniqueTokens(tokens);
  if (unique.length === 0) {
    await secureStorage.remove(STORAGE_KEYS.notificationTokensPendingRemoval);
    return;
  }
  await secureStorage.set(
    STORAGE_KEYS.notificationTokensPendingRemoval,
    JSON.stringify(unique)
  );
}

/** Everything but the token, which is kept in secure storage and compared separately. */
function choicesOf({ token: _token, ...choices }: RegisterDeviceInput): string {
  return JSON.stringify(choices);
}

async function isAlreadyRegistered(input: RegisterDeviceInput): Promise<boolean> {
  const raw = await storage.get(STORAGE_KEYS.notificationRegistration);
  if (raw === null) return false;
  try {
    const last = LastRegistrationSchema.parse(JSON.parse(raw));
    const age = Date.now() - last.sentAt;
    return last.choices === choicesOf(input) && age >= 0 && age < RESEND_AFTER_MS;
  } catch {
    return false;
  }
}

/**
 * Registers first, then retires the old token. The order prevents a token rotation from
 * creating a period where the device is unreachable.
 */
async function registerNotificationDeviceNow(
  input: RegisterDeviceInput,
  force: boolean
): Promise<void> {
  const previous = await secureStorage.get(STORAGE_KEYS.notificationToken);
  if (!force && previous === input.token && (await isAlreadyRegistered(input))) {
    await flushPendingNotificationUnregistrationsNow();
    return;
  }
  await registerDevice(input);
  await storage.set(
    STORAGE_KEYS.notificationRegistration,
    JSON.stringify({ choices: choicesOf(input), sentAt: Date.now() })
  );

  if (previous !== null && previous !== input.token) {
    await writePendingTokens([...(await pendingTokens()), previous]);
  }
  await secureStorage.set(STORAGE_KEYS.notificationToken, input.token);
  // A token registered again after a failed unsubscribe must not then be removed by the retry.
  await writePendingTokens((await pendingTokens()).filter((token) => token !== input.token));
  await flushPendingNotificationUnregistrationsNow();
}

/** `force` sends it even if nothing changed: the reader has just asked for it. */
export function registerNotificationDevice(
  input: RegisterDeviceInput,
  { force = false }: { force?: boolean } = {}
): Promise<void> {
  return enqueueMutation(() => registerNotificationDeviceNow(input, force));
}

/** Retries removal of tokens left behind by a failed rotation or unsubscribe. */
async function flushPendingNotificationUnregistrationsNow(): Promise<void> {
  const tokens = await pendingTokens();
  if (tokens.length === 0) return;

  const failed: string[] = [];
  for (const token of tokens) {
    try {
      await unregisterDevice(token);
    } catch {
      failed.push(token);
    }
  }
  await writePendingTokens(failed);
}

export function flushPendingNotificationUnregistrations(): Promise<void> {
  return enqueueMutation(flushPendingNotificationUnregistrationsNow);
}

/**
 * Makes an unsubscribe durable.
 *
 * The current token is copied into the retry set before any network call. If the phone is
 * offline, a later launch/foreground pass removes it instead of silently continuing to send.
 */
async function unregisterRememberedNotificationDevicesNow(): Promise<void> {
  const current = await secureStorage.get(STORAGE_KEYS.notificationToken);
  const targets = uniqueTokens([...(await pendingTokens()), current]);
  if (targets.length === 0) return;
  await storage.remove(STORAGE_KEYS.notificationRegistration);
  await writePendingTokens(targets);

  const failed: string[] = [];
  for (const token of targets) {
    try {
      await unregisterDevice(token);
      if (token === current) await secureStorage.remove(STORAGE_KEYS.notificationToken);
    } catch {
      failed.push(token);
    }
  }
  await writePendingTokens(failed);
}

export function unregisterRememberedNotificationDevices(): Promise<void> {
  return enqueueMutation(unregisterRememberedNotificationDevicesNow);
}
