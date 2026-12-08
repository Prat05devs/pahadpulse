import { alertKeys } from '@/features/alerts/queries';
import { act, renderWithProviders, waitFor } from '@/test/utils';

import { fetchLive, type Live } from '../services';
import { LiveRefresh } from './live-refresh';
import { WarningsFeedNotice } from './warnings-feed-notice';

jest.mock('../services', () => ({ fetchLive: jest.fn() }));
const mockFetchLive = jest.mocked(fetchLive);

const live = (version: string, warningsCurrent = true): Live => ({ version, warningsCurrent });

async function setUp() {
  mockFetchLive.mockResolvedValue(live('a'));
  const view = await renderWithProviders(<LiveRefresh />);
  // Until the component itself has seen the first answer, a second one is not a change.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(view.queryClient.getQueryData(['live'])).toEqual(live('a'));
  const invalidate = jest.spyOn(view.queryClient, 'invalidateQueries');
  const check = () =>
    act(async () => {
      await view.queryClient.refetchQueries({ queryKey: ['live'] });
    });
  return { invalidate, check };
}

describe('LiveRefresh', () => {
  it('re-reads nothing while the answer is the same', async () => {
    const { invalidate, check } = await setUp();
    await check();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('re-reads warnings when the answer changes', async () => {
    const { invalidate, check } = await setUp();
    mockFetchLive.mockResolvedValue(live('b'));
    await check();
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: alertKeys.all }, expect.anything())
    );
  });

  it('re-reads once when the server is lost, so screens stop claiming to be live', async () => {
    const { invalidate, check } = await setUp();
    mockFetchLive.mockRejectedValue(new Error('offline'));
    await check();
    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(2), { timeout: 3_000 });
  });
});

describe('WarningsFeedNotice', () => {
  it('appears only when the warning feed has gone quiet', async () => {
    mockFetchLive.mockResolvedValue(live('a', false));
    const silent = await renderWithProviders(<WarningsFeedNotice />);
    expect(await silent.findByText(/could not be checked recently/)).toBeTruthy();

    mockFetchLive.mockResolvedValue(live('a'));
    const current = await renderWithProviders(<WarningsFeedNotice />);
    await waitFor(() => expect(current.queryClient.getQueryData(['live'])).toBeDefined());
    expect(current.queryByText(/could not be checked recently/)).toBeNull();
  });
});
