import { ServerOptions } from 'socket.io';
import { env } from './env.config';

export const socketServerOptions: Partial<ServerOptions> = {
  cors: {
    origin: env.ALLOWED_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000,
  maxHttpBufferSize: 16 * 1024,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: false,
  },
};