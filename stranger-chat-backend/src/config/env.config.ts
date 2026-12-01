import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z.string().min(1).default('http://localhost:4200'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  FINGERPRINT_SALT: z.string().min(16, 'FINGERPRINT_SALT must be at least 16 characters'),

  COMMUNITY_GUIDELINES_VERSION: z.string().default('1.0'),
  MESSAGE_RETENTION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  REPORT_RETENTION_DAYS: z.coerce.number().int().min(7).max(365).default(30),
  MATCHMAKING_TIMEOUT_MS: z.coerce.number().int().min(10000).max(300000).default(60000),

  STUN_URLS: z.string().default('stun:stun.l.google.com:19302'),
  TURN_URLS: z.string().optional().default(''),
  TURN_SHARED_SECRET: z.string().optional().default(''),
  TURN_CREDENTIAL_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  ALLOWED_ORIGINS: parsed.data.APP_ORIGIN.split(',').map((origin) => origin.trim()),
  IS_PROD: parsed.data.NODE_ENV === 'production',
  IS_TEST: parsed.data.NODE_ENV === 'test',
} as const;