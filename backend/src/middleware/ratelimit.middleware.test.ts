import { describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';

// A ceiling of 2 so the test can reach it; the real value is sized for production.
jest.unstable_mockModule('../config/constants.js', () => ({
  RATE_LIMIT: { WINDOW_MS: 60_000, MAX_REQUESTS: 2 },
}));

const { isInternalAddress, limiter } = await import('./ratelimit.middleware.js');

/**
 * Behind one proxy, as in production: the client address arrives in X-Forwarded-For.
 * The limiter's counter is module state shared by every test here, so each test uses its own
 * client addresses.
 */
function appWithLimiter(): express.Application {
  const app = express();
  app.set('trust proxy', 1);
  app.use(limiter);
  app.get('/thing', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(
    (error: { statusCode?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(error.statusCode ?? 500).end();
    },
  );
  return app;
}

async function statuses(app: express.Application, clientIp: string, times: number): Promise<number[]> {
  const result: number[] = [];
  for (let i = 0; i < times; i += 1) {
    const response = await request(app).get('/thing').set('X-Forwarded-For', clientIp);
    result.push(response.status);
  }
  return result;
}

describe('isInternalAddress', () => {
  it.each([
    ['127.0.0.1'],
    ['::1'],
    ['172.18.0.1'], // the Docker gateway the website's server-side calls arrive from
    ['10.4.0.7'],
    ['192.168.1.20'],
    ['::ffff:172.18.0.1'],
    ['fd12:3456::1'],
  ])('treats %s as internal', (ip) => {
    expect(isInternalAddress(ip)).toBe(true);
  });

  it.each([
    ['47.15.117.47'],
    ['143.110.247.102'],
    ['172.32.0.1'], // just outside 172.16.0.0/12
    ['::ffff:8.8.8.8'],
    ['2606:4700::6811:190e'],
    ['not-an-ip'],
    [undefined],
  ])('treats %s as public', (ip) => {
    expect(isInternalAddress(ip)).toBe(false);
  });
});

describe('limiter', () => {
  it('stops a public client at the ceiling', async () => {
    expect(await statuses(appWithLimiter(), '47.15.117.47', 3)).toEqual([200, 200, 429]);
  });

  it('never limits the website server calling from inside the host', async () => {
    expect(await statuses(appWithLimiter(), '172.18.0.1', 5)).toEqual([200, 200, 200, 200, 200]);
  });

  it('counts each public client separately', async () => {
    const app = appWithLimiter();
    await statuses(app, '49.36.1.1', 2);

    expect(await statuses(app, '49.36.1.2', 1)).toEqual([200]);
  });

  /**
   * Only the last hop counts (trust proxy 1): a client that sends its own X-Forwarded-For
   * with a private address in front cannot pass as internal.
   */
  it('cannot be bypassed with a forged private address in front', async () => {
    expect(await statuses(appWithLimiter(), '10.0.0.1, 157.32.5.5', 3)).toEqual([200, 200, 429]);
  });
});
