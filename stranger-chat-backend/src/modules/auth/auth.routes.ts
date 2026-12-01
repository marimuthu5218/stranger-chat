import { Router } from 'express';
import { createRateLimiter } from '../../middleware/rate-limit.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { requireAuth } from '../../middleware/auth.middleware';
import { authController } from './auth.controller';
import { ageVerificationSchema, createGuestSchema } from './auth.validation';

export const authRouter = Router();

const authStrictLimiter = createRateLimiter({
  prefix: 'auth-strict',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Please wait a few minutes.',
});

authRouter.post('/age-verification', authStrictLimiter, validateRequest({ body: ageVerificationSchema }), authController.verifyAge);
authRouter.post('/guest', authStrictLimiter, validateRequest({ body: createGuestSchema }), authController.createGuest);
authRouter.post('/refresh', authStrictLimiter, authController.refresh);
authRouter.get('/session', requireAuth, authController.getSession);
authRouter.post('/logout', requireAuth, authController.logout);