import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { isRedisAvailable, redisPubClient, redisSubClient } from '../config/redis.config';
import { socketServerOptions } from '../config/socket.config';
import { logger } from '../shared/utils/logger';
import { AuthenticatedSocket, socketAuthMiddleware } from './socket.middleware';
import { attachSocketEventThrottle, socketConnectionLimitMiddleware } from './socket-rate-limit';
import { registerPresenceHandlers } from './presence.socket';
import { registerMatchSocketHandlers } from './match.socket';
import { registerChatSocketHandlers } from './chat.socket';
import { registerVideoSocketHandlers } from './video.socket';
import { registerSafetySocketHandlers } from './safety.socket';

let ioInstance: Server | null = null;

export function initializeSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, socketServerOptions);
  if (isRedisAvailable()) {
    io.adapter(createAdapter(redisPubClient, redisSubClient));
  }

  io.use(socketConnectionLimitMiddleware);
  io.use(socketAuthMiddleware);

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthenticatedSocket;
    attachSocketEventThrottle(socket, socket.data.user.guestId);

    registerPresenceHandlers(io, socket);
    registerMatchSocketHandlers(io, socket);
    registerChatSocketHandlers(io, socket);
    registerVideoSocketHandlers(io, socket);
    registerSafetySocketHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, guestId: socket.data.user.guestId, reason }, 'Socket disconnected');
    });
  });

  ioInstance = io;
  logger.info(
    { adapter: isRedisAvailable() ? 'redis' : 'in-memory-dev' },
    'Socket.IO server initialized'
  );
  return io;
}

export function getIO(): Server {
  if (!ioInstance) throw new Error('Socket.IO server has not been initialized');
  return ioInstance;
}

export async function closeSocketServer(): Promise<void> {
  if (!ioInstance) return;
  await new Promise<void>((resolve) => {
    ioInstance?.close(() => {
      logger.info('Socket.IO server closed gracefully');
      resolve();
    });
  });
  ioInstance = null;
}