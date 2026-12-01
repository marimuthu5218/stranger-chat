import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { createRateLimiter } from '../../middleware/rate-limit.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { matchController } from './match.controller';

export const matchRouter = Router();

const matchFindSchema = z.object({
  mode: z.enum(['text', 'video']).default('text'),
  interests: z.array(z.string().trim().min(2).max(24)).max(10).optional(),
});

const matchLimiter = createRateLimiter({
  prefix: 'match-find',
  windowMs: 60 * 1000,
  max: 20,
  message: 'Too many matchmaking requests. Please wait a moment.',
});

matchRouter.use(requireAuth);
matchRouter.post('/find', matchLimiter, validateRequest({ body: matchFindSchema }), matchController.find);
matchRouter.post('/cancel', matchController.cancel);
matchRouter.get('/status', matchController.status);