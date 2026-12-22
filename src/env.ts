import 'server-only';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_URL: z.string().url('APP_URL must be a valid URL'),
    APP_NAME: z.string().min(1).default('Solana Machinery Rentals & License Center'),
    TZ: z.string().min(1).default('Africa/Addis_Ababa'),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

    SESSION_COOKIE_NAME: z.string().min(1).default('solana_session'),
    SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
    SESSION_IDLE_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(120),
    SESSION_SECRET: z.string().min(1, 'SESSION_SECRET is required'),

    MAX_SUB_ADMINS: z.coerce.number().int().positive().default(2),
    PASSWORD_MIN_LENGTH: z.coerce.number().int().min(12).default(12),
    LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('./.storage/proofs'),
    MAX_PROOF_SIZE_MB: z.coerce.number().positive().default(5),
    MAX_PROOFS_PER_PAYMENT: z.coerce.number().int().positive().default(3),

    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((val, ctx) => {
    if (val.NODE_ENV === 'production') {
      const isLocalhost =
        val.APP_URL.startsWith('http://localhost') || val.APP_URL.startsWith('http://127.0.0.1');
      if (!val.APP_URL.startsWith('https://') && !isLocalhost) {
        ctx.addIssue({
          code: 'custom',
          path: ['APP_URL'],
          message: 'APP_URL must start with https:// in production',
        });
      }
      const secretBytes = Buffer.byteLength(val.SESSION_SECRET, 'utf8');
      if (secretBytes < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['SESSION_SECRET'],
          message: 'SESSION_SECRET must be at least 32 bytes in production',
        });
      }
    }

    if (val.STORAGE_DRIVER === 's3') {
      const s3Required = [
        'S3_ENDPOINT',
        'S3_REGION',
        'S3_BUCKET',
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
      ] as const;
      for (const key of s3Required) {
        if (!val[key]) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}

export const env: Env = parseEnv();

