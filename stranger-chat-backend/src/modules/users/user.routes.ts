import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { userController } from './user.controller';
import { updateProfileSchema } from './user.validation';

export const userRouter = Router();
userRouter.use(requireAuth);
userRouter.get('/me', userController.getMe);
userRouter.patch('/me', validateRequest({ body: updateProfileSchema }), userController.updateMe);
userRouter.get('/blocked', userController.getBlocked);