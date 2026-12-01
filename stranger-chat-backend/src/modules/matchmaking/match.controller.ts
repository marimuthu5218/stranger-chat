import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { matchService } from './match.service';

export const matchController = {
  async find(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await matchService.findMatch(req.user!.guestId, req.body.mode, req.body.interests);
      sendSuccess(res, result, result.status === 'matched' ? HTTP_STATUS.OK : HTTP_STATUS.ACCEPTED);
    } catch (err) {
      next(err);
    }
  },
  async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await matchService.cancelMatch(req.user!.guestId);
      sendSuccess(res, { cancelled: true }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async status(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await matchService.getStatus(req.user!.guestId);
      sendSuccess(res, data, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};