import { isRedisAvailable, redisClient } from '../../config/redis.config';
import { ConversationMode } from '../chat/conversation.model';
import { selectBestCandidate } from './match.algorithm';
import { CANCEL_MATCH_LUA, CLAIM_OR_ENQUEUE_LUA } from './match.lua';
import { MatchCandidate } from './match.types';

export const MATCH_KEYS = {
  queue: (mode: ConversationMode) => `sc:match:queue:${mode}`,
  active: (guestId: string) => `sc:match:active:${guestId}`,
  meta: (guestId: string) => `sc:match:meta:${guestId}`,
  blocks: (guestId: string) => `sc:blocks:${guestId}`,
};

export type AtomicMatchOutcome =
  | { outcome: 'ALREADY_MATCHED'; conversationId: string }
  | { outcome: 'MATCHED'; partnerGuestId: string; sharedInterests: string[] }
  | { outcome: 'WAITING'; queueSize: number };

const memQueues: Record<ConversationMode, Map<string, MatchCandidate>> = {
  text: new Map(),
  video: new Map(),
};
const memActive = new Map<string, string>();
const memBlocks = new Map<string, Set<string>>();

export class MatchQueue {
  async claimOrEnqueue(
    guestId: string,
    mode: ConversationMode,
    interests: string[],
    timeoutMs: number
  ): Promise<AtomicMatchOutcome> {
    if (!isRedisAvailable()) {
      const existing = memActive.get(guestId);
      if (existing) return { outcome: 'ALREADY_MATCHED', conversationId: existing };

      const q = memQueues[mode];
      q.delete(guestId);

      const reqBlocks = memBlocks.get(guestId) || new Set<string>();
      const eligible = Array.from(q.values()).filter((c) => {
        if (memActive.has(c.guestId)) return false;
        const candBlocks = memBlocks.get(c.guestId);
        return !candBlocks?.has(guestId);
      });

      const best = selectBestCandidate(guestId, interests, eligible, reqBlocks);
      if (best) {
        q.delete(best.candidate.guestId);
        memActive.set(guestId, 'pending');
        memActive.set(best.candidate.guestId, 'pending');
        return {
          outcome: 'MATCHED',
          partnerGuestId: best.candidate.guestId,
          sharedInterests: best.sharedInterests,
        };
      }

      q.set(guestId, { guestId, interests, enqueuedAt: Date.now() });
      return { outcome: 'WAITING', queueSize: q.size };
    }

    const metaTtlSec = Math.max(30, Math.ceil(timeoutMs / 1000) + 15);
    const result = (await redisClient.eval(
      CLAIM_OR_ENQUEUE_LUA,
      4,
      MATCH_KEYS.queue(mode),
      MATCH_KEYS.active(guestId),
      MATCH_KEYS.meta(guestId),
      MATCH_KEYS.blocks(guestId),
      guestId,
      mode,
      JSON.stringify(interests),
      String(Date.now()),
      String(metaTtlSec)
    )) as string[];

    if (result[0] === 'ALREADY_MATCHED') return { outcome: 'ALREADY_MATCHED', conversationId: result[1] };
    if (result[0] === 'MATCHED') {
      const parsedShared = result[2] ? (JSON.parse(result[2]) as string[]) : [];
      return {
        outcome: 'MATCHED',
        partnerGuestId: result[1],
        sharedInterests: Array.isArray(parsedShared) ? parsedShared : [],
      };
    }
    return { outcome: 'WAITING', queueSize: Number(result[1] || 1) };
  }

  async cancel(guestId: string): Promise<void> {
    if (!isRedisAvailable()) {
      memQueues.text.delete(guestId);
      memQueues.video.delete(guestId);
      return;
    }
    await redisClient.eval(
      CANCEL_MATCH_LUA,
      3,
      MATCH_KEYS.queue('text'),
      MATCH_KEYS.queue('video'),
      MATCH_KEYS.meta(guestId),
      guestId
    );
  }

  async bindActiveConversation(
    guestA: string,
    guestB: string,
    conversationId: string,
    ttlSeconds: number = 6 * 60 * 60
  ): Promise<void> {
    if (!isRedisAvailable()) {
      memActive.set(guestA, conversationId);
      memActive.set(guestB, conversationId);
      return;
    }
    const pipeline = redisClient.pipeline();
    pipeline.set(MATCH_KEYS.active(guestA), conversationId, 'EX', ttlSeconds);
    pipeline.set(MATCH_KEYS.active(guestB), conversationId, 'EX', ttlSeconds);
    await pipeline.exec();
  }

  async clearActiveConversation(guestIds: string[]): Promise<void> {
    if (guestIds.length === 0) return;
    if (!isRedisAvailable()) {
      for (const id of guestIds) memActive.delete(id);
      return;
    }
    await redisClient.del(...guestIds.map((id) => MATCH_KEYS.active(id)));
  }

  async addBlock(blockerId: string, blockedUserId: string): Promise<void> {
    if (!isRedisAvailable()) {
      if (!memBlocks.has(blockerId)) memBlocks.set(blockerId, new Set());
      memBlocks.get(blockerId)!.add(blockedUserId);
      return;
    }
    await redisClient.sadd(MATCH_KEYS.blocks(blockerId), blockedUserId);
  }

  async removeBlock(blockerId: string, blockedUserId: string): Promise<void> {
    if (!isRedisAvailable()) {
      memBlocks.get(blockerId)?.delete(blockedUserId);
      return;
    }
    await redisClient.srem(MATCH_KEYS.blocks(blockerId), blockedUserId);
  }

  async getQueueSize(mode: ConversationMode): Promise<number> {
    if (!isRedisAvailable()) return memQueues[mode].size;
    return redisClient.zcard(MATCH_KEYS.queue(mode));
  }

  async getStatus(guestId: string): Promise<{ status: 'idle' | 'waiting' | 'matched'; conversationId: string | null }> {
    if (!isRedisAvailable()) {
      const active = memActive.get(guestId);
      if (active && active !== 'pending') return { status: 'matched', conversationId: active };
      if (memQueues.text.has(guestId) || memQueues.video.has(guestId)) return { status: 'waiting', conversationId: null };
      return { status: 'idle', conversationId: null };
    }
    const [activeConv, metaExists] = await Promise.all([
      redisClient.get(MATCH_KEYS.active(guestId)),
      redisClient.exists(MATCH_KEYS.meta(guestId)),
    ]);
    if (activeConv && activeConv !== 'pending') return { status: 'matched', conversationId: activeConv };
    if (metaExists === 1) return { status: 'waiting', conversationId: null };
    return { status: 'idle', conversationId: null };
  }
}

export const matchQueue = new MatchQueue();