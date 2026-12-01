import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { userService } from './user.service';

export const userController = {
  async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await userService.getMe(req.user!.guestId);
      sendSuccess(res, { user: profile }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async updateMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profile = await userService.updateMe(req.user!.guestId, req.body);
      sendSuccess(res, { user: profile }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async getBlocked(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const blocked = await userService.getBlockedUsers(req.user!.guestId);
      sendSuccess(res, { blocked }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};