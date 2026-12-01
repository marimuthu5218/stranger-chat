import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../../config/env.config';
import { UserModel } from '../users/user.model';
import { HTTP_STATUS } from '../../shared/constants/http-status';

export const devPromoteRouter = Router();

devPromoteRouter.post('/promote-admin', async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (env.IS_PROD || env.NODE_ENV !== 'development') {
      res.status(HTTP_STATUS.NOT_FOUND).json({
        success: false,
        error: { code: 'ROUTE_NOT_FOUND', message: 'Not available outside development', details: [] },
      });
      return;
    }

    const body = (req.body || {}) as { guestId?: string; role?: 'admin' | 'moderator' };
    const role: 'admin' | 'moderator' = body.role === 'moderator' ? 'moderator' : 'admin';

    const user = body.guestId?.trim()
      ? await UserModel.findOneAndUpdate(
          { guestId: body.guestId.trim() },
          { $set: { role } },
          { new: true }
        )
      : await UserModel.findOneAndUpdate(
          {},
          { $set: { role } },
          { sort: { updatedAt: -1 }, new: true }
        );

    if (!user) {
      res.status(HTTP_STATUS.NOT_FOUND).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'No guest user found to promote. Complete /entry first.', details: [] },
      });
      return;
    }

    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: {
        guestId: user.guestId,
        nickname: user.nickname,
        role: user.role,
        nextStep: 'Refresh http://localhost:4200 to receive a new admin JWT, then open /admin.',
      },
    });
  } catch (err) {
    next(err);
  }
});