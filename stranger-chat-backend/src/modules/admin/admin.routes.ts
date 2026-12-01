import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validation.middleware';
import { adminController } from './admin.controller';
import {
  adminBanUserSchema,
  adminGuestIdParamSchema,
  adminIdParamSchema,
  adminListQuerySchema,
  reviewAppealSchema,
  reviewReportSchema,
} from './admin.validation';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('moderator', 'admin'));
adminRouter.get('/dashboard', adminController.dashboard);
adminRouter.get('/reports', validateRequest({ query: adminListQuerySchema }), adminController.listReports);
adminRouter.patch('/reports/:id', validateRequest({ params: adminIdParamSchema, body: reviewReportSchema }), adminController.reviewReport);
adminRouter.post('/users/:id/ban', validateRequest({ params: adminGuestIdParamSchema, body: adminBanUserSchema }), adminController.banUser);
adminRouter.get('/bans', validateRequest({ query: adminListQuerySchema }), adminController.listBans);
adminRouter.patch('/bans/:id/appeal', requireRole('admin'), validateRequest({ params: adminIdParamSchema, body: reviewAppealSchema }), adminController.reviewAppeal);
adminRouter.get('/audit-logs', validateRequest({ query: adminListQuerySchema }), adminController.auditLogs);