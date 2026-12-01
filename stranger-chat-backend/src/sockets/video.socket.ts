import { Server } from 'socket.io';
import { z } from 'zod';
import { chatService } from '../modules/chat/chat.service';
import { AuthenticatedSocket } from './socket.middleware';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const sdpSchema = z.object({
  conversationId: z.string().regex(objectIdRegex),
  sdp: z.object({
    type: z.enum(['offer', 'answer']),
    sdp: z.string().min(10).max(16000),
  }),
});

const iceCandidateSchema = z.object({
  conversationId: z.string().regex(objectIdRegex),
  candidate: z.object({
    candidate: z.string().max(2048),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional(),
    usernameFragment: z.string().nullable().optional(),
  }),
});

const videoEndSchema = z.object({
  conversationId: z.string().regex(objectIdRegex),
  reason: z.string().max(64).optional(),
});

export function registerVideoSocketHandlers(_io: Server, socket: AuthenticatedSocket): void {
  const { guestId } = socket.data.user;

  socket.on('video:offer', async (rawPayload: unknown) => {
    const parsed = sdpSchema.safeParse(rawPayload);
    if (!parsed.success || parsed.data.sdp.type !== 'offer') return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, true);
      socket.to(`room:${parsed.data.conversationId}`).emit('video:offer', {
        conversationId: parsed.data.conversationId,
        sdp: parsed.data.sdp,
        fromGuestId: guestId,
      });
    } catch {
      socket.emit('error', { code: 'VIDEO_SIGNAL_FORBIDDEN', message: 'Unauthorized video offer' });
    }
  });

  socket.on('video:answer', async (rawPayload: unknown) => {
    const parsed = sdpSchema.safeParse(rawPayload);
    if (!parsed.success || parsed.data.sdp.type !== 'answer') return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, true);
      socket.to(`room:${parsed.data.conversationId}`).emit('video:answer', {
        conversationId: parsed.data.conversationId,
        sdp: parsed.data.sdp,
        fromGuestId: guestId,
      });
    } catch {
      socket.emit('error', { code: 'VIDEO_SIGNAL_FORBIDDEN', message: 'Unauthorized video answer' });
    }
  });

  socket.on('video:ice-candidate', async (rawPayload: unknown) => {
    const parsed = iceCandidateSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, true);
      socket.to(`room:${parsed.data.conversationId}`).emit('video:ice-candidate', {
        conversationId: parsed.data.conversationId,
        candidate: parsed.data.candidate,
        fromGuestId: guestId,
      });
    } catch {
      // Ignore unauthorized ICE candidates
    }
  });

  socket.on('video:end', async (rawPayload: unknown) => {
    const parsed = videoEndSchema.safeParse(rawPayload);
    if (!parsed.success) return;
    try {
      await chatService.assertParticipant(parsed.data.conversationId, guestId, false);
      socket.to(`room:${parsed.data.conversationId}`).emit('video:end', {
        conversationId: parsed.data.conversationId,
        reason: parsed.data.reason || 'ended',
      });
    } catch {
      // Safe no-op
    }
  });
}