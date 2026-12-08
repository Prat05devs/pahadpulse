import { type NextFunction, type Request, type Response, Router } from 'express';

import { CACHE_TTL_LIVE_VERSION } from '../config/constants.js';
import * as liveController from '../controllers/live.controller.js';
import { cacheMiddleware } from '../middleware/cache.middleware.js';
import { successResponse } from '../utils/response.js';

const liveRouter = Router();

liveRouter.get(
  '/',
  cacheMiddleware(CACHE_TTL_LIVE_VERSION),
  async (_req: Request, res: Response, next: NextFunction) => {
    const result = await liveController.getLiveVersion();
    result.match(
      (version) => {
        res.json(successResponse(version, 'Live version fetched successfully'));
      },
      (error) => {
        next(error);
      },
    );
  },
);

export default liveRouter;
