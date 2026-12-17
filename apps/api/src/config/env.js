import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3002),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().min(1).default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),
  HOLD_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  MAX_SEATS_PER_BOOKING: z.coerce.number().int().positive().default(8),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5175'),
  BOOKING_CLOSE_MINUTES: z.coerce.number().int().positive().default(15),
  VIEW_DEDUPE_SECONDS: z.coerce.number().int().positive().default(1800),
  TRENDING_CACHE_SECONDS: z.coerce.number().int().positive().default(60),
  APP_TIMEZONE: z.string().min(1).default('Asia/Ho_Chi_Minh'),
});

/**
 * @typedef {z.infer<typeof envSchema>} Env
 */

/**
 * Validate environment variables and fail fast on invalid config.
 * @param {Record<string, string | undefined>} [source=process.env]
 * @returns {Env}
 */
export function parseEnv(source = process.env) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

export const env = parseEnv(process.env);
