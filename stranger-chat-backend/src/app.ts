import { devPromoteRouter } from './modules/admin/dev-promote.routes';
import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { v4 as uuidv4 } from 'uuid';
import { env } from './config/env.config';
import { isDatabaseHealthy } from './config/database.config';
import { isRedisHealthy } from './config/redis.config';
import { logger } from './shared/utils/logger';
import { HTTP_STATUS } from './shared/constants/http-status';
import { sendSuccess } from './shared/utils/api-response';
import { helmetSecurityMiddleware, permissionsPolicyMiddleware } from './middleware/security.middleware';
import { globalApiLimiter } from './middleware/rate-limit.middleware';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware';
import { getOnlineUserCount } from './sockets/presence.socket';
import { authRouter } from './modules/auth/auth.routes';
import { userRouter } from './modules/users/user.routes';
import { matchRouter } from './modules/matchmaking/match.routes';
import { chatRouter } from './modules/chat/chat.routes';
import { videoRouter } from './modules/video/video.routes';
import { blockRouter, reportRouter } from './modules/reports/report.routes';
import { adminRouter } from './modules/admin/admin.routes';

function sanitizeObject(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeObject);
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizeObject(val);
    }
    return clean;
  }
  return value;
}

function noSqlSanitizeMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body) req.body = sanitizeObject(req.body);
  if (req.query) req.query = sanitizeObject(req.query) as Request['query'];
  if (req.params) req.params = sanitizeObject(req.params) as Request['params'];
  next();
}

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.header('x-request-id');
    const requestId = incomingId && incomingId.length <= 64 ? incomingId : `req_${uuidv4()}`;
    res.locals.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  });

  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => (res.locals.requestId as string) || uuidv4(),
      autoLogging: { ignore: (req) => req.url === '/api/health' },
    })
  );

  app.use(helmetSecurityMiddleware);
  app.use(permissionsPolicyMiddleware);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin) || /^https:\/\/stranger-chat(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    })
  );

  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '16kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));
  app.use(noSqlSanitizeMiddleware);

  app.get('/api/health', async (_req: Request, res: Response) => {
    const [mongoOk, redisOk] = await Promise.all([isDatabaseHealthy(), isRedisHealthy()]);
    const healthy = mongoOk && redisOk;
    return sendSuccess(
      res,
      {
        status: healthy ? 'ok' : 'degraded',
        uptimeSeconds: Math.floor(process.uptime()),
        services: { mongodb: mongoOk ? 'up' : 'down', redis: redisOk ? 'up' : 'down' },
        guidelinesVersion: env.COMMUNITY_GUIDELINES_VERSION,
      },
      healthy ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE
    );
  });

  app.use('/api', globalApiLimiter);

  app.get('/api/stats/online', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const onlineCount = await getOnlineUserCount();
      sendSuccess(res, { onlineCount }, HTTP_STATUS.OK);
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/matches', matchRouter);
  app.use('/api/conversations', chatRouter);
  app.use('/api/video', videoRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/blocks', blockRouter);
  app.use('/api/admin', adminRouter);
  if (!env.IS_PROD && env.NODE_ENV === 'development') { app.use('/api/dev', devPromoteRouter); }

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}