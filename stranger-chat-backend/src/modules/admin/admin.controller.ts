import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { sendSuccess } from '../../shared/utils/api-response';
import { ReportStatus } from '../reports/report.model';
import { adminService } from './admin.service';

export const adminController = {
  async dashboard(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await adminService.getDashboardStats(), HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async listReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.listReports({
        status: req.query.status as ReportStatus | undefined,
        page: Number(req.query.page || 1),
        limit: Number(req.query.limit || 20),
      });
      sendSuccess(res, data, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async reviewReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const role = req.user!.role === 'admin' ? 'admin' : 'moderator';
      const result = await adminService.reviewReport(String(req.params.id), req.user!.guestId, role, req.body);
      sendSuccess(res, result, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async banUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const role = req.user!.role === 'admin' ? 'admin' : 'moderator';
      const result = await adminService.banUser(String(req.params.id), req.user!.guestId, role, req.body);
      sendSuccess(res, result, HTTP_STATUS.CREATED);
    } catch (err) {
      next(err);
    }
  },
  async listBans(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await adminService.listBans(Number(req.query.page || 1), Number(req.query.limit || 20)), HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async reviewAppeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const role = req.user!.role === 'admin' ? 'admin' : 'moderator';
      const data = await adminService.reviewAppeal(String(req.params.id), req.user!.guestId, role, req.body);
      sendSuccess(res, data, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
  async auditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      sendSuccess(res, await adminService.getAuditLogs(Number(req.query.page || 1), Number(req.query.limit || 30)), HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  },
};