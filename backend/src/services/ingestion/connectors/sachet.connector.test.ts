import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';

import { err, ok } from 'neverthrow';

import { ERRORS } from '../../../utils/errors.js';

const mockFetchText = jest.fn<(url: string, options?: unknown) => Promise<unknown>>();
const mockEnv: { SACHET_RELAY_URL?: string; SACHET_RELAY_KEY?: string } = {};

jest.unstable_mockModule('../../../utils/http.js', () => ({ fetchText: mockFetchText }));
jest.unstable_mockModule('../../../config/env.js', () => ({ env: mockEnv }));

const mockUpsert = jest.fn<(input: unknown) => Promise<unknown>>();
jest.unstable_mockModule('../../../repositories/alert.repository.js', () => ({
  AlertRepository: { upsert: mockUpsert, cancel: jest.fn() },
}));
jest.unstable_mockModule('../../../repositories/area.repository.js', () => ({
  AreaRepository: {
    findByCode: () => Promise.resolve(ok({ id: 1 })),
    listDistrictNames: () => Promise.resolve(ok([])),
  },
}));

const { fetchSachet, SachetConnector } = await import('./sachet.connector.js');

const RELAY = 'https://www.pahadpulse.live/api/relay/sachet';
const KEY = 'k'.repeat(40);

beforeEach(() => {
  mockFetchText.mockReset();
  mockFetchText.mockResolvedValue(ok('<rss/>'));
  delete mockEnv.SACHET_RELAY_URL;
  delete mockEnv.SACHET_RELAY_KEY;
});

describe('fetchSachet', () => {
  it('fetches SACHET directly when no relay is configured', async () => {
    await fetchSachet({ resource: 'feed' });
    await fetchSachet({ resource: 'alert', identifier: '1789996329134009' });
    await fetchSachet({ resource: 'polygon', identifier: '1789996329134009' });

    expect(mockFetchText.mock.calls.map(([url]) => url)).toEqual([
      'https://sachet.ndma.gov.in/cap_public_website/rss/rss_uttarakhand.xml',
      'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=1789996329134009',
      'https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=1789996329134009',
    ]);
  });

  it('asks the relay for the resource by name, with the key, when one is configured', async () => {
    mockEnv.SACHET_RELAY_URL = RELAY;
    mockEnv.SACHET_RELAY_KEY = KEY;

    await fetchSachet({ resource: 'feed' });
    await fetchSachet({ resource: 'polygon', identifier: '1789996329134009' });

    expect(mockFetchText.mock.calls.map(([url]) => url)).toEqual([
      `${RELAY}?resource=feed`,
      `${RELAY}?resource=polygon&identifier=1789996329134009`,
    ]);
    expect(mockFetchText).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ headers: { 'x-relay-key': KEY } }),
    );
  });
});

describe('SachetConnector', () => {
  const fixture = (name: string) =>
    readFileSync(new URL(`../../../__tests__/fixtures/${name}`, import.meta.url), 'utf8');
  const index = fixture('sachet-uk-index.sample.html');
  const document = fixture('sachet-alert.sample.xml');
  const listed = new Set(index.match(/identifier=\d+/g)).size;

  const START = new Date('2026-12-08T10:00:00Z');
  const run = (connector: InstanceType<typeof SachetConnector>, minutes: number) =>
    connector.fetch({
      sourceId: 1,
      sourceKey: 'sachet-ndma',
      runId: 1,
      now: new Date(START.getTime() + minutes * 60_000),
    });
  const documentsFetched = () =>
    mockFetchText.mock.calls.filter(([url]) => url.includes('/FetchXMLFile')).length;

  beforeEach(() => {
    mockUpsert.mockReset();
    mockUpsert.mockResolvedValue(ok(1));
    mockFetchText.mockImplementation((url) =>
      Promise.resolve(ok(url.includes('/rss/') ? index : document)),
    );
  });

  it('reads each warning once, then only the index until it is due a second look', async () => {
    const connector = new SachetConnector();

    const first = (await run(connector, 0))._unsafeUnwrap();
    expect(first.rowsWritten).toBe(listed);
    expect(documentsFetched()).toBe(listed);

    const second = (await run(connector, 3))._unsafeUnwrap();
    expect(second.rowsWritten).toBe(0);
    expect(second.vintage).toBe(first.vintage);
    expect(documentsFetched()).toBe(listed);

    await run(connector, 15);
    expect(documentsFetched()).toBe(listed * 2);
  });

  it('tries a warning it could not read again on the very next poll', async () => {
    const connector = new SachetConnector();
    mockUpsert.mockResolvedValueOnce(err(ERRORS.DATABASE_ERROR));

    expect((await run(connector, 0))._unsafeUnwrap().rowsRejected).toBe(1);
    expect((await run(connector, 3))._unsafeUnwrap().rowsWritten).toBe(1);
  });

  it('fails the run when the index loads but no warning in it can be read', async () => {
    mockFetchText.mockImplementation((url) =>
      Promise.resolve(ok(url.includes('/rss/') ? index : '<html>Access denied</html>')),
    );

    expect((await run(new SachetConnector(), 0)).isErr()).toBe(true);
  });
});
