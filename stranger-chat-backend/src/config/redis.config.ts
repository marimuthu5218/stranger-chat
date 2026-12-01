import Redis, { RedisOptions } from 'ioredis';
import { env } from './env.config';
import { logger } from '../shared/utils/logger';

const redisOptions: RedisOptions = {
  maxRetriesPerRequest: 2,
  enableReadyCheck: true,
  lazyConnect: true,
  retryStrategy(times) {
    if (!env.IS_PROD && times > 2) return null;
    return Math.min(times * 100, 3000);
  },
};

export const redisClient = new Redis(env.REDIS_URL, redisOptions);
export const redisPubClient = new Redis(env.REDIS_URL, redisOptions);
export const redisSubClient = new Redis(env.REDIS_URL, redisOptions);

let redisConnected = false;

export function isRedisAvailable(): boolean {
  return redisConnected;
}

function attachListeners(client: Redis, name: string): void {
  client.on('ready', () => {
    if (name === 'primary') redisConnected = true;
    logger.info({ client: name }, 'Redis client ready');
  });
  client.on('error', (err) => {
    if (env.IS_PROD) logger.error({ err, client: name }, 'Redis client error');
  });
  client.on('close', () => {
    if (name === 'primary') redisConnected = false;
  });
}

attachListeners(redisClient, 'primary');
attachListeners(redisPubClient, 'pubsub-pub');
attachListeners(redisSubClient, 'pubsub-sub');

export async function connectRedis(): Promise<void> {
  try {
    await Promise.all([
      redisClient.connect(),
      redisPubClient.connect(),
      redisSubClient.connect(),
    ]);
    redisConnected = true;
  } catch (err) {
    if (env.IS_PROD) throw err;
    redisConnected = false;
    redisClient.disconnect(false);
    redisPubClient.disconnect(false);
    redisSubClient.disconnect(false);
    logger.warn(
      'Redis unavailable on localhost:6379 — running in local development in-memory mode. Start Docker/Redis for multi-instance mode.'
    );
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!redisConnected) return;
  await Promise.allSettled([
    redisClient.quit(),
    redisPubClient.quit(),
    redisSubClient.quit(),
  ]);
  redisConnected = false;
  logger.info('Redis clients closed gracefully');
}

export async function isRedisHealthy(): Promise<boolean> {
  if (!redisConnected) return !env.IS_PROD;
  try {
    const reply = await redisClient.ping();
    return reply === 'PONG';
  } catch {
    return false;
  }
}