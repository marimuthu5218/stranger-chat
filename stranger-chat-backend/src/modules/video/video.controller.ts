import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { videoService } from './video.service';

export const videoController = {
  async createSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const session = await videoService.createVideoSession(
        req.body.conversationId,
        req.user!.guestId,
        req.body.cameraCheck
      );
      sendSuccess(res, session, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};