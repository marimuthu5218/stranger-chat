import mongoose from 'mongoose';
import { env } from '../../config/env.config';
import { isRedisAvailable, redisClient } from '../../config/redis.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { logger } from '../../shared/utils/logger';
import { getIO } from '../../sockets/socket.server';
import { matchQueue } from '../matchmaking/match.queue';
import { abuseDetectorService } from '../reports/abuse-detector.service';
import { reportService } from '../reports/report.service';
import { UserModel } from '../users/user.model';
import { ConversationModel, IConversation } from './conversation.model';
import { IMessage, MessageModel } from './message.model';

export interface MessageDTO {
  id: string;
  conversationId: string;
  clientMessageId: string;
  senderId: string;
  content: string;
  messageType: 'text' | 'system';
  createdAt: string;
}

export interface ConversationDetailsDTO {
  id: string;
  mode: 'text' | 'video';
  status: 'active' | 'ended' | 'terminated_by_moderation';
  matchedInterests: string[];
  startedAt: string;
  endedAt: string | null;
  peer: {
    guestId: string;
    nickname: string;
    avatarSeed: string;
    online: boolean;
  };
}

export type EndConversationReason =
  | 'partner_left'
  | 'partner_disconnected'
  | 'moderation'
  | 'blocked';

const MESSAGE_RATE_WINDOW_SEC = 10;
const MESSAGE_RATE_MAX = 15;

export function toMessageDTO(doc: IMessage): MessageDTO {
  return {
    id: doc._id.toString(),
    conversationId: doc.conversationId.toString(),
    clientMessageId: doc.clientMessageId,
    senderId: doc.senderId,
    content: doc.content,
    messageType: doc.messageType,
    createdAt: doc.createdAt.toISOString(),
  };
}

export class ChatService {
  async assertParticipant(
    conversationId: string,
    guestId: string,
    requireActive: boolean = false
  ): Promise<IConversation> {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw new AppError('Invalid conversation ID', HTTP_STATUS.BAD_REQUEST, 'INVALID_IDENTIFIER');
    }

    const conversation = await ConversationModel.findById(conversationId);
    if (!conversation) {
      throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND, 'CONVERSATION_NOT_FOUND');
    }

    if (!conversation.participants.includes(guestId)) {
      throw new AppError(
        'You are not authorized to access this conversation',
        HTTP_STATUS.FORBIDDEN,
        'CONVERSATION_FORBIDDEN'
      );
    }

    if (requireActive && conversation.status !== 'active') {
      throw new AppError(
        'This conversation has already ended',
        HTTP_STATUS.CONFLICT,
        'CONVERSATION_ENDED'
      );
    }

    return conversation;
  }

  async getConversationDetails(
    conversationId: string,
    guestId: string
  ): Promise<ConversationDetailsDTO> {
    const conversation = await this.assertParticipant(conversationId, guestId, false);
    const peerId = conversation.participants.find((id) => id !== guestId) || '';
    const peer = await UserModel.findOne({ guestId: peerId }).lean();

    return {
      id: conversation._id.toString(),
      mode: conversation.mode,
      status: conversation.status,
      matchedInterests: conversation.matchedInterests,
      startedAt: conversation.startedAt.toISOString(),
      endedAt: conversation.endedAt ? conversation.endedAt.toISOString() : null,
      peer: {
        guestId: peerId,
        nickname: peer?.nickname || 'Anonymous Stranger',
        avatarSeed: peer?.avatarSeed || peerId,
        online: peer ? peer.status !== 'offline' && peer.status !== 'banned' : false,
      },
    };
  }

  async getMessages(
    conversationId: string,
    guestId: string,
    cursor?: string,
    limit: number = 50
  ): Promise<{ messages: MessageDTO[]; nextCursor: string | null }> {
    await this.assertParticipant(conversationId, guestId, false);

    const filter: Record<string, unknown> = {
      conversationId: new mongoose.Types.ObjectId(conversationId),
    };
    if (cursor && mongoose.isValidObjectId(cursor)) {
      filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };
    }

    const docs = await MessageModel.find(filter).sort({ _id: -1 }).limit(limit + 1);
    const hasMore = docs.length > limit;
    const sliced = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore ? sliced[sliced.length - 1]._id.toString() : null;

    return { messages: sliced.reverse().map(toMessageDTO), nextCursor };
  }

  async sendMessage(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    content: string;
  }): Promise<{ message: MessageDTO; duplicate: boolean }> {
    const conversation = await this.assertParticipant(
      params.conversationId,
      params.senderId,
      true
    );

    await this.enforceMessageRateLimit(params.senderId);

    const abuseCheck = abuseDetectorService.inspectText(params.content);
    if (abuseCheck.flagged) {
      await reportService.recordAutomatedStrike(
        params.senderId,
        abuseCheck.strikeIncrement,
        abuseCheck.categories
      );

      if (abuseCheck.blockDelivery) {
        throw new AppError(
          'Message blocked for violating 18+ Community Guidelines.',
          HTTP_STATUS.FORBIDDEN,
          'ABUSE_CONTENT_BLOCKED'
        );
      }
    }

    const expiresAt = new Date(Date.now() + env.MESSAGE_RETENTION_HOURS * 60 * 60 * 1000);

    try {
      const created = await MessageModel.create({
        conversationId: conversation._id,
        clientMessageId: params.clientMessageId,
        senderId: params.senderId,
        content: params.content,
        messageType: 'text',
        flagged: abuseCheck.flagged,
        expiresAt,
      });

      return { message: toMessageDTO(created), duplicate: false };
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        const existing = await MessageModel.findOne({
          conversationId: conversation._id,
          senderId: params.senderId,
          clientMessageId: params.clientMessageId,
        });
        if (existing) {
          return { message: toMessageDTO(existing), duplicate: true };
        }
      }
      throw err;
    }
  }

  async endConversation(
    conversationId: string,
    actorGuestId: string,
    reason: EndConversationReason
  ): Promise<{ ended: boolean; participants: string[]; mode: 'text' | 'video' }> {
    const conversation = await this.assertParticipant(conversationId, actorGuestId, false);

    if (conversation.status !== 'active') {
      await matchQueue.clearActiveConversation(conversation.participants);
      return { ended: false, participants: conversation.participants, mode: conversation.mode };
    }

    const endedAt = new Date();
    const expiresAt = new Date(endedAt.getTime() + env.MESSAGE_RETENTION_HOURS * 60 * 60 * 1000);

    conversation.status = reason === 'moderation' ? 'terminated_by_moderation' : 'ended';
    conversation.endedAt = endedAt;
    conversation.endedBy = actorGuestId;
    conversation.expiresAt = expiresAt;
    await conversation.save();

    await matchQueue.clearActiveConversation(conversation.participants);
    await UserModel.updateMany(
      { guestId: { $in: conversation.participants }, status: 'in_chat' },
      { $set: { status: 'online', lastSeen: endedAt } }
    );

    this.notifyAndTearDownRoom(conversationId, conversation.participants, actorGuestId, reason);
    return { ended: true, participants: conversation.participants, mode: conversation.mode };
  }

  async handleUserDisconnect(guestId: string): Promise<void> {
    const status = await matchQueue.getStatus(guestId);
    if (status.status !== 'matched' || !status.conversationId) return;

    try {
      await this.endConversation(status.conversationId, guestId, 'partner_disconnected');
    } catch (err) {
      logger.warn({ err, guestId, conversationId: status.conversationId }, 'Disconnect chat cleanup failed');
    }
  }

  private async enforceMessageRateLimit(guestId: string): Promise<void> {
    if (env.IS_TEST || !isRedisAvailable()) return;
    const key = `sc:rl:msg:${guestId}`;
    const count = await redisClient.incr(key);
    if (count === 1) await redisClient.expire(key, MESSAGE_RATE_WINDOW_SEC);
    if (count > MESSAGE_RATE_MAX) {
      throw new AppError(
        'You are sending messages too fast. Please pause for a few seconds.',
        HTTP_STATUS.TOO_MANY_REQUESTS,
        'MESSAGE_RATE_LIMITED'
      );
    }
  }

  private notifyAndTearDownRoom(
    conversationId: string,
    participants: string[],
    actorGuestId: string,
    reason: EndConversationReason
  ): void {
    try {
      const io = getIO();
      const roomName = `room:${conversationId}`;

      for (const participantId of participants) {
        const publicReason =
          reason === 'blocked' && participantId !== actorGuestId ? 'partner_left' : reason;

        io.to(`user:${participantId}`).emit('match:ended', {
          conversationId,
          reason: publicReason,
          endedBySelf: participantId === actorGuestId,
        });
      }

      io.in(roomName).socketsLeave(roomName);
    } catch {
      // Safe fallback when Socket.IO is absent in unit tests
    }
  }
}

export const chatService = new ChatService();