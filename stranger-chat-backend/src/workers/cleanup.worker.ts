import { env } from '../config/env.config';
import { isRedisAvailable, redisClient } from '../config/redis.config';
import { logger } from '../shared/utils/logger';
import { getIO } from '../sockets/socket.server';
import { REDIS_ONLINE_USERS_KEY } from '../sockets/presence.socket';
import { GuestSessionModel } from '../modules/auth/guest-session.model';
import { ConversationMode, ConversationModel } from '../modules/chat/conversation.model';
import { MATCH_KEYS } from '../modules/matchmaking/match.queue';

const CLEANUP_INTERVAL_MS = 60 * 1000;
const STALE_CONVERSATION_HOURS = 6;

export class CleanupWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  start(): void {
    if (this.timer || env.IS_TEST) return;
    this.timer = setInterval(() => void this.runCycle(), CLEANUP_INTERVAL_MS);
    this.timer.unref();
    logger.info({ intervalMs: CLEANUP_INTERVAL_MS }, 'Background cleanup worker started');
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    logger.info('Background cleanup worker stopped');
  }

  async runCycle(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const [staleQueueCleaned, staleConvsClosed, expiredSessionsPurged] = await Promise.all([
        this.sweepMatchQueues(),
        this.closeAbandonedConversations(),
        this.purgeExpiredRevokedSessions(),
      ]);
      await this.reconcileOnlinePresence();
      if (staleQueueCleaned > 0 || staleConvsClosed > 0 || expiredSessionsPurged > 0) {
        logger.info({ staleQueueCleaned, staleConvsClosed, expiredSessionsPurged }, 'Cleanup cycle reclaimed stale state');
      }
    } catch (err) {
      logger.error({ err }, 'Cleanup worker cycle failed');
    } finally {
      this.running = false;
    }
  }

  private async sweepMatchQueues(): Promise<number> { if (!isRedisAvailable()) return 0; if (!isRedisAvailable()) return 0;
    const cutoffScore = Date.now() - (env.MATCHMAKING_TIMEOUT_MS + 15_000);
    const modes: ConversationMode[] = ['text', 'video'];
    let removedTotal = 0;

    for (const mode of modes) {
      const queueKey = MATCH_KEYS.queue(mode);
      const expiredIds = await redisClient.zrangebyscore(queueKey, '-inf', cutoffScore);
      if (expiredIds.length > 0) {
        const pipeline = redisClient.pipeline();
        pipeline.zrem(queueKey, ...expiredIds);
        for (const id of expiredIds) pipeline.del(MATCH_KEYS.meta(id));
        await pipeline.exec();
        removedTotal += expiredIds.length;
      }
    }
    return removedTotal;
  }

  private async closeAbandonedConversations(): Promise<number> {
    const cutoff = new Date(Date.now() - STALE_CONVERSATION_HOURS * 60 * 60 * 1000);
    const result = await ConversationModel.updateMany(
      { status: 'active', startedAt: { $lt: cutoff } },
      { $set: { status: 'ended', endedAt: new Date(), endedBy: 'system' } }
    );
    return result.modifiedCount;
  }

  private async purgeExpiredRevokedSessions(): Promise<number> {
    const result = await GuestSessionModel.deleteMany({
      $or: [
        { expiresAt: { $lt: new Date() } },
        { revokedAt: { $ne: null, $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      ],
    });
    return result.deletedCount;
  }

  private async reconcileOnlinePresence(): Promise<void> { if (!isRedisAvailable()) return; if (!isRedisAvailable()) return;
    try {
      const io = getIO();
      const clusterSockets = await io.fetchSockets();
      const liveGuestIds = new Set<string>();
      for (const s of clusterSockets) {
        const guestId = (s.data as { user?: { guestId?: string } })?.user?.guestId;
        if (guestId) liveGuestIds.add(guestId);
      }
      const trackedIds = await redisClient.smembers(REDIS_ONLINE_USERS_KEY);
      const staleIds = trackedIds.filter((id) => !liveGuestIds.has(id));
      if (staleIds.length > 0) await redisClient.srem(REDIS_ONLINE_USERS_KEY, ...staleIds);
    } catch {
      // Skip if Socket.IO is not initialized
    }
  }
}

export const cleanupWorker = new CleanupWorker();