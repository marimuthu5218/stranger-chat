import http from 'http';
import { createApp } from './app';
import { env } from './config/env.config';
import { connectDatabase, disconnectDatabase } from './config/database.config';
import { connectRedis, disconnectRedis } from './config/redis.config';
import { closeSocketServer, initializeSocketServer } from './sockets/socket.server';
import { cleanupWorker } from './workers/cleanup.worker';
import { logger } from './shared/utils/logger';

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await connectRedis();

  const app = createApp();
  const httpServer = http.createServer(app);

  initializeSocketServer(httpServer);
  cleanupWorker.start();

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'StrangerChat backend listening');
  });

  let shuttingDown = false;
  const gracefulShutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutdown signal received; draining connections');

    const forceExitTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10000);
    forceExitTimer.unref();

    try {
      cleanupWorker.stop();
      await closeSocketServer();
      if (httpServer && httpServer.listening) await new Promise<void>((resolve, reject) => { httpServer.close((err) => (err ? reject(err) : resolve()));
      });
      await disconnectRedis();
      await disconnectDatabase();
      logger.info('StrangerChat backend shut down cleanly');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  process.once('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => void gracefulShutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ reason }, 'Unhandled promise rejection');
    void gracefulShutdown('unhandledRejection');
  });
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception');
    void gracefulShutdown('uncaughtException');
  });
}

void bootstrap();