import { Server } from 'socket.io';
import { AppError } from '../shared/errors/app-error';
import { logger } from '../shared/utils/logger';
import { chatService } from '../modules/chat/chat.service';
import {
  socketLeaveSchema,
  socketSendMessageSchema,
  socketTypingSchema,
} from '../modules/chat/chat.validation';
import { matchQueue } from '../modules/matchmaking/match.queue';
import { matchService } from '../modules/matchmaking/match.service';
import { AuthenticatedSocket } from './socket.middleware';

export function registerChatSocketHandlers(io: Server, socket: AuthenticatedSocket): void {
  const { guestId } = socket.data.user;

  void (async () => {
    try {
      const status = await matchQueue.getStatus(guestId);
      if (status.status === 'matched' && status.conversationId) {
        await chatService.assertParticipant(status.conversationId, guestId, true);
        await socket.join(`room:${status.conversationId}`);
      }
    } catch (err) {
      logger.debug({ err, guestId }, 'Skipped auto-rejoin on socket connect');
    }
  })();

  socket.on('chat:send', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
    try {
      const parsed = socketSendMessageSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const errPayload = {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid message payload',
        };
        socket.emit('error', errPayload);
        ack?.({ ok: false, error: errPayload });
        return;
      }

      const { message, duplicate } = await chatService.sendMessage({
        conversationId: parsed.data.conversationId,
        senderId: guestId,
        clientMessageId: parsed.data.clientMessageId,
        content: parsed.data.content,
      });

      const roomName = `room:${parsed.data.conversationId}`;
      if (!socket.rooms.has(roomName)) await socket.join(roomName);
      if (!duplicate) io.to(roomName).emit('chat:message', message);

      ack?.({ ok: true, data: message });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'CHAT_SEND_FAILED';
      const message = err instanceof AppError ? err.message : 'Unable to send message';
      socket.emit('error', { code, message });
      ack?.({ ok: false, error: { code, message } });
    }
  });

  socket.on('chat:typing', async (rawPayload: unknown) => {
    const parsed = socketTypingSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, true);
      socket.to(`room:${parsed.data.conversationId}`).emit('chat:typing', {
        conversationId: parsed.data.conversationId,
        guestId,
      });
    } catch {
      // Ignore unauthorized typing events
    }
  });

  socket.on('chat:stop-typing', async (rawPayload: unknown) => {
    const parsed = socketTypingSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, true);
      socket.to(`room:${parsed.data.conversationId}`).emit('chat:stop-typing', {
        conversationId: parsed.data.conversationId,
        guestId,
      });
    } catch {
      // Ignore unauthorized typing events
    }
  });

  socket.on('chat:leave', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
    try {
      const parsed = socketLeaveSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid leave request' } });
        return;
      }
      const result = await chatService.endConversation(parsed.data.conversationId, guestId, 'partner_left');
      if (parsed.data.findNext) await matchService.findMatch(guestId, result.mode);
      ack?.({ ok: true });
    } catch (err) {
      const code = err instanceof AppError ? err.code : 'CHAT_LEAVE_FAILED';
      const message = err instanceof AppError ? err.message : 'Unable to leave conversation';
      socket.emit('error', { code, message });
      ack?.({ ok: false, error: { code, message } });
    }
  });

  socket.on('disconnect', () => {
    void (async () => {
      try {
        const remaining = await io.in(`user:${guestId}`).fetchSockets();
        if (remaining.length === 0) await chatService.handleUserDisconnect(guestId);
      } catch (err) {
        logger.error({ err, guestId }, 'Error cleaning up active chat on disconnect');
      }
    })();
  });
}