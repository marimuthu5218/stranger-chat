import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const adminListQuerySchema = z.object({
  status: z.enum(['open', 'under_review', 'resolved_actioned', 'dismissed']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid identifier'),
});

export const adminGuestIdParamSchema = z.object({
  id: z.string().trim().min(4).max(64),
});

export const reviewReportSchema = z.object({
  status: z.enum(['under_review', 'resolved_actioned', 'dismissed']),
  resolutionNote: z.string().trim().max(500).optional().default(''),
  enforcementAction: z.enum(['none', 'temporary_ban', 'permanent_ban']).optional().default('none'),
  banDurationHours: z.coerce.number().int().min(1).max(720).optional().default(24),
});

export const adminBanUserSchema = z.object({
  type: z.enum(['temporary', 'permanent']),
  reason: z.string().trim().min(5).max(500),
  durationHours: z.coerce.number().int().min(1).max(720).optional().default(24),
});

export const reviewAppealSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewerNote: z.string().trim().min(3).max(500),
});