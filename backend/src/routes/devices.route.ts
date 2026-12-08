import { type NextFunction, type Request, type Response, Router } from 'express';
import { z } from 'zod';

import { MAX_TRIPS_PER_DEVICE } from '../config/constants.js';
import { DeviceRepository } from '../repositories/device.repository.js';
import { validateRequest } from '../middleware/validate-request.middleware.js';
import { getTourismGuide } from '../services/tourism-guide.service.js';
import { SELECTABLE_TOPICS } from '../types/notification.js';
import { toMysqlUtcDatetime } from '../utils/datetime.js';
import { successResponse } from '../utils/response.js';

/**
 * Device registration for notifications.
 *
 * No account, and nothing that identifies a person: a device sends the push token the OS
 * gave it and what it wants to hear about, and can delete both again. The phone holds the
 * choices; each registration is the whole of them, and replaces what was stored. `accounts` is deferred (accounts.md §8) and a
 * notification does not need to know who anyone is.
 *
 * Expo's token format is checked rather than accepting any string — the token is sent
 * straight to Expo's API, and a registry full of junk is both a cost per dispatch and an
 * invitation to use this endpoint as a way to make this server post arbitrary strings
 * somewhere else.
 */
const EXPO_TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{1,128}\]$/;

const SLUG = z.string().regex(/^[a-z0-9-]{1,64}$/, 'expected a slug');

const TRIP = z.object({
  /** A place in the travel guide, or the district itself. */
  destination: SLUG,
  district: SLUG,
  // Whole half-hours, so people leaving for one place at one time share one briefing.
  departsAt: z.iso
    .datetime({ offset: true })
    .refine((value) => Date.parse(value) % (30 * 60 * 1000) === 0, 'expected a whole half-hour'),
});

const SCHEMA = {
  REGISTER_BODY: z.object({
    token: z.string().regex(EXPO_TOKEN, 'expected an Expo push token'),
    platform: z.enum(['ios', 'android']),
    language: z.enum(['en', 'hi']).default('en'),
    // Absent from an app older than notification choices, which is told apart by that.
    preferences: z
      .object({
        topics: z.array(z.enum(SELECTABLE_TOPICS)).max(SELECTABLE_TOPICS.length),
        /** Null: all of Uttarakhand. */
        districts: z.array(SLUG).min(1).max(13).nullable(),
      })
      .optional(),
    trips: z.array(TRIP).max(MAX_TRIPS_PER_DEVICE).default([]),
  }),
  UNREGISTER_BODY: z.object({
    token: z.string().regex(EXPO_TOKEN, 'expected an Expo push token'),
  }),
} as const;

/** Anything the guide does not list is briefed as the district it is in. */
function knownDestination(trip: z.infer<typeof TRIP>): string {
  const guide = getTourismGuide();
  const places = [...guide.charDham, ...guide.pilgrimages, ...guide.destinations];
  return places.some((place) => place.slug === trip.destination) ? trip.destination : trip.district;
}

const deviceRouter = Router();

deviceRouter.post(
  '/',
  validateRequest({ body: SCHEMA.REGISTER_BODY }),
  async (req: Request, res: Response, next: NextFunction) => {
    const body = req.validated.body as z.infer<typeof SCHEMA.REGISTER_BODY>;
    const result = await DeviceRepository.register({
      token: body.token,
      platform: body.platform,
      language: body.language,
      topics: body.preferences?.topics ?? null,
      districts: body.preferences?.districts ?? null,
      trips: body.trips.map((trip) => ({
        destination: knownDestination(trip),
        district: trip.district,
        departsAt: toMysqlUtcDatetime(trip.departsAt) ?? trip.departsAt,
      })),
    });
    result.match(
      () => {
        res.status(201).json(successResponse(null, 'Device registered for notifications'));
      },
      (error) => {
        next(error);
      },
    );
  },
);

/**
 * POST rather than DELETE with the token in the path: a push token is long, contains
 * brackets, and belongs in a body rather than in a URL that ends up in access logs.
 */
deviceRouter.post(
  '/unregister',
  validateRequest({ body: SCHEMA.UNREGISTER_BODY }),
  async (req: Request, res: Response, next: NextFunction) => {
    const { token } = req.validated.body as z.infer<typeof SCHEMA.UNREGISTER_BODY>;
    const result = await DeviceRepository.unregister(token);
    result.match(
      () => {
        res.json(successResponse(null, 'Device removed'));
      },
      (error) => {
        next(error);
      },
    );
  },
);

export default deviceRouter;
