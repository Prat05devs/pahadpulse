import { BlockList, isIP } from 'node:net';

import rateLimit from 'express-rate-limit';

import { RATE_LIMIT } from '../config/constants.js';
import { ERRORS } from '../utils/errors.js';

/**
 * Loopback and private ranges: callers on the server itself, never a member of the public.
 *
 * The website renders its pages server-side by calling this API, and every one of those calls
 * arrives from the Docker gateway — one address standing in for all of the website's
 * visitors. Counted like a member of the public, a busy hour would spend that one address's
 * allowance and every page would render its error state at once.
 *
 * `req.ip` cannot be steered into these ranges from outside: `trust proxy` is 1, so it is the
 * address Caddy saw, and Caddy writes the forwarding header itself instead of passing on the
 * client's.
 */
const INTERNAL_RANGES = new BlockList();
INTERNAL_RANGES.addSubnet('127.0.0.0', 8, 'ipv4');
INTERNAL_RANGES.addSubnet('10.0.0.0', 8, 'ipv4');
INTERNAL_RANGES.addSubnet('172.16.0.0', 12, 'ipv4');
INTERNAL_RANGES.addSubnet('192.168.0.0', 16, 'ipv4');
INTERNAL_RANGES.addAddress('::1', 'ipv6');
INTERNAL_RANGES.addSubnet('fc00::', 7, 'ipv6');

/** True for a loopback or private address, including its IPv4-mapped IPv6 form. */
export function isInternalAddress(ip: string | undefined): boolean {
  if (ip === undefined) return false;
  const address = ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
  const family = isIP(address);
  if (family === 0) return false;
  return INTERNAL_RANGES.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

export const limiter = rateLimit({
  windowMs: RATE_LIMIT.WINDOW_MS,
  limit: RATE_LIMIT.MAX_REQUESTS,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => isInternalAddress(req.ip),
  handler: (_req, _res, next) => {
    next(ERRORS.RATE_LIMITED);
  },
});
