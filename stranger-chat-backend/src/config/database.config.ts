import mongoose from 'mongoose';
import { logger } from '../shared/utils/logger';

let memoryServer: { stop: () => Promise<boolean> } | null = null;

export function isDatabaseHealthy(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function connectDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI || 'mongodb+srv://strangerchatadmin:Strangerchat2026@strangerchat.fayno5c.mongodb.net/strangerchat?retryWrites=true&w=majority';
  const isProd = process.env.NODE_ENV === 'production';

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    logger.info('MongoDB connected');
  } catch (err) {
    if (isProd || uri.startsWith('mongodb+srv://')) {
      logger.error({ err }, 'MongoDB connection failed in production');
      throw err;
    }

    logger.warn('Local MongoDB unreachable on 27017 — starting embedded mongodb-memory-server for development');
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create();
    memoryServer = mongod;
    await mongoose.connect(mongod.getUri());
    logger.info('Connected to embedded mongodb-memory-server');
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
