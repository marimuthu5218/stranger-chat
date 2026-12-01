import { env } from '../../config/env.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { logger } from '../../shared/utils/logger';
import { getIO } from '../../sockets/socket.server';
import { getOnlineUserCount } from '../../sockets/presence.socket';
import { ConversationMode, ConversationModel } from '../chat/conversation.model';
import { UserModel } from '../users/user.model';
import { normalizeInterests } from './match.algorithm';
import { matchQueue } from './match.queue';
import { MatchFoundPayload, MatchResult } from './match.types';

export class MatchService {
  private readonly timeoutHandles = new Map<string, NodeJS.Timeout>();

  async findMatch(guestId: string, mode: ConversationMode, requestedInterests?: string[]): Promise<MatchResult> {
    const user = await UserModel.findOne({ guestId }).lean();
    if (!user) throw new AppError('User profile not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    if (user.status === 'banned' || user.status === 'suspended') {
      throw new AppError('Account restricted from matchmaking', HTTP_STATUS.FORBIDDEN, 'ACCOUNT_RESTRICTED');
    }

    const interests = requestedInterests !== undefined
      ? normalizeInterests(requestedInterests)
      : normalizeInterests(user.interests);

    const atomicOutcome = await matchQueue.claimOrEnqueue(guestId, mode, interests, env.MATCHMAKING_TIMEOUT_MS);

    if (atomicOutcome.outcome === 'ALREADY_MATCHED') {
      throw new AppError('You are already in an active conversation.', HTTP_STATUS.CONFLICT, 'ALREADY_IN_CONVERSATION');
    }

    if (atomicOutcome.outcome === 'WAITING') {
      await UserModel.updateOne({ guestId }, { $set: { status: 'waiting', lastSeen: new Date() } });
      this.scheduleTimeout(guestId, mode);
      this.emitSafe(`user:${guestId}`, 'match:waiting', { mode, timeoutMs: env.MATCHMAKING_TIMEOUT_MS });
      return { status: 'waiting', queueSize: atomicOutcome.queueSize, mode, timeoutMs: env.MATCHMAKING_TIMEOUT_MS };
    }

    const partnerGuestId = atomicOutcome.partnerGuestId;
    this.clearTimeoutHandle(guestId);
    this.clearTimeoutHandle(partnerGuestId);

    const partner = await UserModel.findOne({ guestId: partnerGuestId }).lean();
    if (!partner) {
      await matchQueue.clearActiveConversation([guestId, partnerGuestId]);
      throw new AppError('Matched peer unavailable; please retry', HTTP_STATUS.CONFLICT, 'MATCH_RETRY');
    }

    const expiresAt = new Date(Date.now() + env.MESSAGE_RETENTION_HOURS * 60 * 60 * 1000);
    try {
      const conversation = await ConversationModel.create({
        participants: [guestId, partnerGuestId],
        matchedInterests: atomicOutcome.sharedInterests,
        mode,
        status: 'active',
        startedAt: new Date(),
        expiresAt,
      });

      const conversationId = conversation._id.toString();
      await matchQueue.bindActiveConversation(guestId, partnerGuestId, conversationId);
      await UserModel.updateMany(
        { guestId: { $in: [guestId, partnerGuestId] } },
        { $set: { status: 'in_chat', lastSeen: new Date() } }
      );
      await this.joinSocketsToRoom(guestId, partnerGuestId, conversationId);

      const payloadForRequester: MatchFoundPayload = {
        conversationId,
        mode,
        peer: { guestId: partner.guestId, nickname: partner.nickname, avatarSeed: partner.avatarSeed },
        sharedInterests: atomicOutcome.sharedInterests,
        isInitiator: true,
      };
      const payloadForPartner: MatchFoundPayload = {
        conversationId,
        mode,
        peer: { guestId: user.guestId, nickname: user.nickname, avatarSeed: user.avatarSeed },
        sharedInterests: atomicOutcome.sharedInterests,
        isInitiator: false,
      };

      this.emitSafe(`user:${guestId}`, 'match:found', payloadForRequester);
      this.emitSafe(`user:${partnerGuestId}`, 'match:found', payloadForPartner);

      return {
        status: 'matched',
        conversationId,
        mode,
        timeoutMs: env.MATCHMAKING_TIMEOUT_MS,
        sharedInterests: atomicOutcome.sharedInterests,
        partnerGuestId,
      };
    } catch (err) {
      await matchQueue.clearActiveConversation([guestId, partnerGuestId]);
      logger.error({ err, guestId, partnerGuestId }, 'Failed to finalize match conversation');
      throw err;
    }
  }

  async cancelMatch(guestId: string): Promise<void> {
    this.clearTimeoutHandle(guestId);
    await matchQueue.cancel(guestId);
    await UserModel.updateOne({ guestId, status: 'waiting' }, { $set: { status: 'online', lastSeen: new Date() } });
  }

  async getStatus(guestId: string) {
    const [queueStatus, onlineCount] = await Promise.all([matchQueue.getStatus(guestId), getOnlineUserCount()]);
    return { ...queueStatus, onlineCount };
  }

  async handleDisconnect(guestId: string): Promise<void> {
    this.clearTimeoutHandle(guestId);
    await matchQueue.cancel(guestId);
  }

  private scheduleTimeout(guestId: string, mode: ConversationMode): void {
    this.clearTimeoutHandle(guestId);
    const handle = setTimeout(() => {
      this.timeoutHandles.delete(guestId);
      void (async () => {
        try {
          const current = await matchQueue.getStatus(guestId);
          if (current.status === 'waiting') {
            await this.cancelMatch(guestId);
            this.emitSafe(`user:${guestId}`, 'match:ended', { conversationId: null, mode, reason: 'timeout' });
          }
        } catch (err) {
          logger.error({ err, guestId }, 'Error running matchmaking timeout cleanup');
        }
      })();
    }, env.MATCHMAKING_TIMEOUT_MS);
    handle.unref();
    this.timeoutHandles.set(guestId, handle);
  }

  private clearTimeoutHandle(guestId: string): void {
    const existing = this.timeoutHandles.get(guestId);
    if (existing) {
      clearTimeout(existing);
      this.timeoutHandles.delete(guestId);
    }
  }

  private async joinSocketsToRoom(guestA: string, guestB: string, conversationId: string): Promise<void> {
    try {
      const io = getIO();
      io.in(`user:${guestA}`).socketsJoin(`room:${conversationId}`);
      io.in(`user:${guestB}`).socketsJoin(`room:${conversationId}`);
    } catch {
      // Ignore in isolated tests
    }
  }

  private emitSafe(room: string, event: string, payload: unknown): void {
    try {
      getIO().to(room).emit(event, payload);
    } catch {
      // Ignore in isolated tests
    }
  }
}

export const matchService = new MatchService();