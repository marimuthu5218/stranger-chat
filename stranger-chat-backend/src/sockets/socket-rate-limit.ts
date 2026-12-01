import { Socket } from 'socket.io';
import { env } from '../config/env.config';
import { isRedisAvailable, redisClient } from '../config/redis.config';
import { logger } from '../shared/utils/logger';

const MAX_CONCURRENT_SOCKETS_PER_IP = 12;
const MAX_EVENTS_PER_10_SECONDS = 45;

export async function socketConnectionLimitMiddleware(
  socket: Socket,
  next: (err?: Error) => void
): Promise<void> {
  if (env.IS_TEST || !isRedisAvailable()) {
    next();
    return;
  }

  const clientIp =
    (socket.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    socket.handshake.address ||
    'unknown';
  const key = `sc:conn:ip:${clientIp}`;

  try {
    const active = await redisClient.incr(key);
    await redisClient.expire(key, 3600);
    if (active > MAX_CONCURRENT_SOCKETS_PER_IP) {
      await redisClient.decr(key);
      next(new Error('CONNECTION_LIMIT_EXCEEDED'));
      return;
    }
    socket.once('disconnect', () => {
      void redisClient.decr(key).then((r) => (r <= 0 ? redisClient.del(key) : 0)).catch(() => undefined);
    });
    next();
  } catch (err) {
    logger.error({ err }, 'Socket IP rate-limit check failed');
    next();
  }
}

export function attachSocketEventThrottle(socket: Socket, guestId: string): void {
  if (env.IS_TEST) return;
  let windowStart = Date.now();
  let eventCount = 0;

  socket.use((_packet, next) => {
    const now = Date.now();
    if (now - windowStart >= 10_000) {
      windowStart = now;
      eventCount = 0;
    }
    eventCount += 1;
    if (eventCount > MAX_EVENTS_PER_10_SECONDS) {
      logger.warn({ guestId, socketId: socket.id }, 'Socket event flood detected');
      socket.emit('error', {
        code: 'SOCKET_RATE_LIMITED',
        message: 'Too many real-time events. Please slow down.',
        retryAfterMs: 10_000,
      });
      next(new Error('SOCKET_RATE_LIMITED'));
      return;
    }
    next();
  });
}