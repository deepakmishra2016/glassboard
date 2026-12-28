import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  CLIENT_ORIGINS: z.string().default('*'),
  DATABASE_URL: z
    .string()
    .default('postgresql://glassboard:glassboard_dev_password@localhost:5432/glassboard?schema=public'),
  REDIS_URL: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-only-glassboard-access-secret-please-change-32'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-glassboard-refresh-secret-please-change-32'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  APPLE_BUNDLE_ID: z.string().default('com.glassboard.app'),
  EXPO_ACCESS_TOKEN: z.string().optional().default(''),
  TURN_TIMEOUT_SECONDS: z.coerce.number().int().min(10).max(120).default(30),
  DISCONNECT_GRACE_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
  ROOM_CODE_LENGTH: z.coerce.number().int().min(5).max(8).default(6),
  INVITE_BASE_URL: z.string().default('https://play.glassboard.app/join'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const corsOrigins: string[] | boolean =
  env.CLIENT_ORIGINS === '*'
    ? true
    : env.CLIENT_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean);
