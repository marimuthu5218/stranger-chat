import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { createRateLimiter } from '../../middleware/rate-limit.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { reportController } from './report.controller';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createReportSchema = z.object({
  reportedUserId: z.string().trim().min(4).max(64),
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId'),
  reason: z.enum(['nudity', 'hate_speech', 'harassment', 'underage', 'gender_solicitation', 'fake_camera', 'spam', 'other']),
  details: z.string().trim().max(500).optional(),
});

const appealSchema = z.object({
  banId: z.string().regex(objectIdRegex, 'Invalid banId'),
  message: z.string().trim().min(10).max(1000),
});

const blockSchema = z.object({
  blockedUserId: z.string().trim().min(4).max(64),
  conversationId: z.string().regex(objectIdRegex).optional(),
});

const unblockParamsSchema = z.object({
  userId: z.string().trim().min(4).max(64),
});

const reportLimiter = createRateLimiter({
  prefix: 'reports',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many report submissions. Please try again later.',
});

const appealLimiter = createRateLimiter({
  prefix: 'appeals',
  windowMs: 24 * 60 * 60 * 1000,
  max: 3,
  message: 'Maximum daily ban appeals reached.',
});

export const reportRouter = Router();
reportRouter.post('/', requireAuth, reportLimiter, validateRequest({ body: createReportSchema }), reportController.createReport);
reportRouter.get('/mine', requireAuth, reportController.getMyReports);
reportRouter.post('/appeals', appealLimiter, validateRequest({ body: appealSchema }), reportController.submitAppeal);

export const blockRouter = Router();
blockRouter.use(requireAuth);
blockRouter.post('/', validateRequest({ body: blockSchema }), reportController.blockUser);
blockRouter.delete('/:userId', validateRequest({ params: unblockParamsSchema }), reportController.unblockUser);