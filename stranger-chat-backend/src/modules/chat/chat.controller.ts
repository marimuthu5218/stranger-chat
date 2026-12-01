import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { chatService } from './chat.service';

export const chatController = {
  async getConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const conversation = await chatService.getConversationDetails(String(req.params.id), req.user!.guestId);
      sendSuccess(res, { conversation }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async getMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const cursor = req.query.cursor as string | undefined;
      const limit = Number(req.query.limit || 50);
      const data = await chatService.getMessages(String(req.params.id), req.user!.guestId, cursor, limit);
      sendSuccess(res, data, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};