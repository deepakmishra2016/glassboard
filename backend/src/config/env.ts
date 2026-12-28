import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEV_ACCESS_FALLBACK = 'dev-only-glassboard-access-secret-please-change-32';
const DEV_REFRESH_FALLBACK = 'dev-only-glassboard-refresh-secret-please-change-32';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  CLIENT_ORIGINS: z.string().default('*'),
  DATABASE_URL: z
    .string()
    .default('postgresql://glassboard:glassboard_dev_password@localhost:5432/glassboard?schema=public'),
  REDIS_URL: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z.string().min(16).default(DEV_ACCESS_FALLBACK),
  JWT_REFRESH_SECRET: z.string().min(16).default(DEV_REFRESH_FALLBACK),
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

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Validates security-critical settings for production deployments.
 * Refuses weak/default JWT secrets, identical access/refresh secrets, or wildcard CORS.
 */
export function validateProductionConfig(config: AppEnv): string[] {
  const errors: string[] = [];
  if (config.NODE_ENV !== 'production') return errors;

  const isWeak = (secret: string) =>
    secret.length < 32 ||
    secret.startsWith('dev-only-') ||
    secret.toLowerCase().includes('change-me') ||
    secret.toLowerCase().includes('replace-with');

  if (isWeak(config.JWT_ACCESS_SECRET)) {
    errors.push('JWT_ACCESS_SECRET must be a strong random secret of at least 32 characters in production.');
  }
  if (isWeak(config.JWT_REFRESH_SECRET)) {
    errors.push('JWT_REFRESH_SECRET must be a strong random secret of at least 32 characters in production.');
  }
  if (config.JWT_ACCESS_SECRET === config.JWT_REFRESH_SECRET) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct in production.');
  }
  if (config.CLIENT_ORIGINS.trim() === '*' || config.CLIENT_ORIGINS.trim() === '') {
    errors.push('CLIENT_ORIGINS must specify explicit allowed origins (no wildcard *) in production.');
  }
  if (config.DATABASE_URL.includes('glassboard_dev_password')) {
    errors.push('DATABASE_URL must not use the default development password in production.');
  }
  return errors;
}

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.issues);
  process.exit(1);
}

const prodErrors = validateProductionConfig(parsed.data);
if (prodErrors.length > 0) {
  console.error('[Security] Refusing to start in production due to insecure configuration:');
  for (const e of prodErrors) console.error(`  - ${e}`);
  process.exit(1);
}

export const env = parsed.data;

export const corsOrigins: string[] | boolean =
  env.CLIENT_ORIGINS === '*'
    ? true
    : env.CLIENT_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean);
