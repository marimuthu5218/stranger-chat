import { Server } from 'socket.io';
import { z } from 'zod';
import { AppError } from '../shared/errors/app-error';
import { logger } from '../shared/utils/logger';
import { matchService } from '../modules/matchmaking/match.service';
import { AuthenticatedSocket } from './socket.middleware';

const matchFindPayloadSchema = z
  .object({
    mode: z.enum(['text', 'video']).default('text'),
    interests: z.array(z.string().trim().min(2).max(24)).max(10).optional(),
  })
  .default({ mode: 'text' });

export function registerMatchSocketHandlers(_io: Server, socket: AuthenticatedSocket): void {
  const { guestId } = socket.data.user;

  socket.on('match:find', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
    try {
      const parsed = matchFindPayloadSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        const errPayload = { code: 'VALIDATION_ERROR', message: 'Invalid matchmaking payload' };
        socket.emit('error', errPayload);
        ack?.({ ok: false, error: errPayload });
        return;
      }
      const result = await matchService.findMatch(guestId, parsed.data.mode, parsed.data.interests);
      ack?.({ ok: true, data: result });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'MATCH_ERROR';
      const message = err instanceof AppError ? err.message : 'Unable to process matchmaking request';
      socket.emit('error', { code, message });
      ack?.({ ok: false, error: { code, message } });
    }
  });

  socket.on('match:cancel', async (_payload?: unknown, ack?: (res: unknown) => void) => {
    try {
      await matchService.cancelMatch(guestId);
      ack?.({ ok: true });
    } catch (err) {
      logger.error({ err, guestId }, 'Error cancelling matchmaking via socket');
      ack?.({ ok: false });
    }
  });

  socket.on('disconnect', () => {
    void matchService.handleDisconnect(guestId).catch((err) => {
      logger.error({ err, guestId }, 'Failed to remove disconnected user from match queue');
    });
  });
}