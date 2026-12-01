import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { buildFingerprintHash } from '../../shared/utils/crypto.util';
import { reportService } from './report.service';

export const reportController = {
  async createReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await reportService.createReport({
        reporterId: req.user!.guestId,
        reportedUserId: req.body.reportedUserId,
        conversationId: req.body.conversationId,
        reason: req.body.reason,
        details: req.body.details,
      });
      sendSuccess(res, result, HTTP_STATUS.CREATED);
    } catch (err) {
      next(err);
    }
  },
  async getMyReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reports = await reportService.getMyReports(req.user!.guestId);
      sendSuccess(res, { reports }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async submitAppeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fingerprintHash = buildFingerprintHash(req.ip, req.header('user-agent'));
      const result = await reportService.submitAppeal(req.body.banId, fingerprintHash, req.body.message);
      sendSuccess(res, result, HTTP_STATUS.CREATED);
    } catch (err) {
      next(err);
    }
  },
  async blockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await reportService.blockUser(
        req.user!.guestId,
        req.body.blockedUserId,
        req.body.conversationId
      );
      sendSuccess(res, result, HTTP_STATUS.CREATED);
    } catch (err) {
      next(err);
    }
  },
  async unblockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await reportService.unblockUser(req.user!.guestId, String(req.params.userId));
      sendSuccess(res, result, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};