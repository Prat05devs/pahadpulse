import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '@/lib/api';
import { LiveRefresh } from './live-refresh';

const router = { refresh: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const get = vi.spyOn(apiClient, 'get');
const answer = (version: string) => get.mockResolvedValue({ version });

const setVisibility = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};
const wait = (minutes: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(minutes * 60 * 1000);
  });
const open = async (ageMs = 0) => {
  render(<LiveRefresh renderedAt={Date.now() - ageMs} />);
  await wait(0);
};

describe('LiveRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    router.refresh.mockReset();
    get.mockReset();
    answer('a');
    setVisibility('visible');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('only asks while nothing changes', async () => {
    await open();
    await wait(10);
    expect(get.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(get.mock.calls.length).toBeLessThanOrEqual(6);
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it('re-reads the page after a change, until the caches must have caught up', async () => {
    await open();
    answer('b');
    await wait(5);
    expect(router.refresh).toHaveBeenCalledTimes(3);
    await wait(10);
    expect(router.refresh).toHaveBeenCalledTimes(3);
  });

  it('asks for nothing while hidden, then at once when the reader returns', async () => {
    await open();
    setVisibility('hidden');
    answer('b');
    get.mockClear();
    await wait(30);
    expect(get).not.toHaveBeenCalled();
    setVisibility('visible');
    await wait(0);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('renews a page that was already old when it was opened', async () => {
    await open(60 * 60 * 1000);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it('leaves the page alone when the API cannot be reached', async () => {
    await open();
    get.mockRejectedValue(new Error('offline'));
    await wait(5);
    answer('a');
    await wait(5);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
