import { Server } from 'socket.io';
import { isRedisAvailable, redisClient } from '../config/redis.config';
import { UserModel } from '../modules/users/user.model';
import { logger } from '../shared/utils/logger';
import { AuthenticatedSocket } from './socket.middleware';

export const REDIS_ONLINE_USERS_KEY = 'sc:online:users';
const localOnlineUsers = new Set<string>();

export async function getOnlineUserCount(): Promise<number> {
  if (!isRedisAvailable()) return localOnlineUsers.size;
  return redisClient.scard(REDIS_ONLINE_USERS_KEY);
}

export function registerPresenceHandlers(io: Server, socket: AuthenticatedSocket): void {
  const { guestId } = socket.data.user;

  void (async () => {
    try {
      await socket.join(`user:${guestId}`);
      if (isRedisAvailable()) await redisClient.sadd(REDIS_ONLINE_USERS_KEY, guestId);
      else localOnlineUsers.add(guestId);

      await UserModel.updateOne({ guestId }, { $set: { status: 'online', lastSeen: new Date() } });
      io.emit('user:online', { onlineCount: await getOnlineUserCount() });
    } catch (err) {
      logger.error({ err, guestId }, 'Failed to register user online presence');
    }
  })();

  socket.on('disconnect', () => {
    void (async () => {
      try {
        const remainingSockets = await io.in(`user:${guestId}`).fetchSockets();
        if (remainingSockets.length === 0) {
          if (isRedisAvailable()) await redisClient.srem(REDIS_ONLINE_USERS_KEY, guestId);
          else localOnlineUsers.delete(guestId);

          await UserModel.updateOne({ guestId }, { $set: { status: 'offline', lastSeen: new Date() } });
          io.emit('user:offline', { onlineCount: await getOnlineUserCount() });
        }
      } catch (err) {
        logger.error({ err, guestId }, 'Failed to clean up user offline presence');
      }
    })();
  });
}