import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { createRateLimiter } from '../../middleware/rate-limit.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { videoController } from './video.controller';

export const videoRouter = Router();

const videoSessionSchema = z.object({
  conversationId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid conversationId'),
  cameraCheck: z.object({
    hasLiveVideoTrack: z.boolean(),
    virtualCameraDetected: z.boolean(),
    frameMotionDetected: z.boolean(),
    width: z.number().int().min(0).max(7680),
    height: z.number().int().min(0).max(4320),
  }),
});

const videoSessionLimiter = createRateLimiter({
  prefix: 'video-session',
  windowMs: 60 * 1000,
  max: 15,
  message: 'Too many video session requests. Please wait a moment.',
});

videoRouter.use(requireAuth);
videoRouter.post('/session', videoSessionLimiter, validateRequest({ body: videoSessionSchema }), videoController.createSession);