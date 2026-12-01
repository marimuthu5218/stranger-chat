import { Server } from 'socket.io';
import { z } from 'zod';
import { AppError } from '../shared/errors/app-error';
import { createReportSchema } from '../modules/reports/report.routes';
import { reportService } from '../modules/reports/report.service';
import { AuthenticatedSocket } from './socket.middleware';

const socketBlockSchema = z.object({
  blockedUserId: z.string().trim().min(4).max(64),
  conversationId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
});

export function registerSafetySocketHandlers(_io: Server, socket: AuthenticatedSocket): void {
  const { guestId } = socket.data.user;

  socket.on('user:block', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
    const parsed = socketBlockSchema.safeParse(rawPayload);
    if (!parsed.success) {
      ack?.({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid block request' } });
      return;
    }
    try {
      const result = await reportService.blockUser(guestId, parsed.data.blockedUserId, parsed.data.conversationId);
      ack?.({ ok: true, data: result });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'BLOCK_FAILED';
      const message = err instanceof AppError ? err.message : 'Unable to block user';
      socket.emit('error', { code, message });
      ack?.({ ok: false, error: { code, message } });
    }
  });

  socket.on('user:report', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
    const parsed = createReportSchema.safeParse(rawPayload);
    if (!parsed.success) {
      const errPayload = { code: 'VALIDATION_ERROR', message: 'Invalid report payload' };
      socket.emit('error', errPayload);
      ack?.({ ok: false, error: errPayload });
      return;
    }
    try {
      const result = await reportService.createReport({
        reporterId: guestId,
        reportedUserId: parsed.data.reportedUserId,
        conversationId: parsed.data.conversationId,
        reason: parsed.data.reason,
        details: parsed.data.details,
      });
      ack?.({ ok: true, data: result });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'REPORT_FAILED';
      const message = err instanceof AppError ? err.message : 'Unable to submit report';
      socket.emit('error', { code, message });
      ack?.({ ok: false, error: { code, message } });
    }
  });
}