import rateLimit from 'express-rate-limit';
import { RedisStore, RedisReply } from 'rate-limit-redis';
import { isRedisAvailable, redisClient } from '../config/redis.config';
import { env } from '../config/env.config';
import { HTTP_STATUS } from '../shared/constants/http-status';

interface RateLimitOptions {
  prefix: string;
  windowMs: number;
  max: number;
  message: string;
}

export function createRateLimiter(options: RateLimitOptions) {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    passOnStoreError: true,
    skip: () => env.IS_TEST,
    store:
      !env.IS_TEST && isRedisAvailable()
        ? new RedisStore({
            prefix: `rl:${options.prefix}:`,
            sendCommand: (...args: string[]) =>
              redisClient.call(args[0], ...args.slice(1)) as Promise<RedisReply>,
          })
        : undefined,
    handler: (_req, res) => {
      const requestId = (res.locals.requestId as string) || 'unknown';
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: options.message,
          details: [],
        },
        meta: {
          requestId,
          timestamp: new Date().toISOString(),
        },
      });
    },
  });
}

export const globalApiLimiter = createRateLimiter({
  prefix: 'global',
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many requests. Please slow down and try again shortly.',
});