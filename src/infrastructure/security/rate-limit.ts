import 'server-only';
import { RateLimiterMemory, RateLimiterRes } from 'rate-limiter-flexible';

const loginIpLimiter = new RateLimiterMemory({
  points: 10,
  duration: 15 * 60,
});

const loginUserLimiter = new RateLimiterMemory({
  points: 5,
  duration: 15 * 60,
});

const writeLimiter = new RateLimiterMemory({
  points: 60,
  duration: 60,
});

const uploadLimiter = new RateLimiterMemory({
  points: 20,
  duration: 60 * 60,
});

const exportLimiter = new RateLimiterMemory({
  points: 10,
  duration: 60 * 60,
});

const permanentDeleteLimiter = new RateLimiterMemory({
  points: 5,
  duration: 15 * 60,
});

export class RateLimitExceededError extends Error {
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message?: string) {
    const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    super(message ?? `Too many failed attempts. Try again in ${mins} minutes.`);
    this.name = 'RateLimitExceededError';
    this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
  }
}

async function consumeOrThrow(limiter: RateLimiterMemory, key: string): Promise<void> {
  try {
    await limiter.consume(key);
  } catch (err) {
    if (err instanceof RateLimiterRes) {
      const retrySecs = Math.ceil(err.msBeforeNext / 1000);
      throw new RateLimitExceededError(retrySecs);
    }
    throw err;
  }
}

export async function checkLoginIpRateLimit(ip: string): Promise<void> {
  await consumeOrThrow(loginIpLimiter, ip || 'unknown');
}

export async function checkLoginUsernameRateLimit(username: string): Promise<void> {
  await consumeOrThrow(loginUserLimiter, username.trim().toLowerCase());
}

export async function resetLoginRateLimits(ip: string, username: string): Promise<void> {
  await Promise.all([
    loginIpLimiter.delete(ip || 'unknown').catch(() => undefined),
    loginUserLimiter.delete(username.trim().toLowerCase()).catch(() => undefined),
  ]);
}

export async function checkWriteRateLimit(userId: string): Promise<void> {
  await consumeOrThrow(writeLimiter, userId);
}

export async function checkUploadRateLimit(userId: string): Promise<void> {
  await consumeOrThrow(uploadLimiter, userId);
}

export async function checkExportRateLimit(userId: string): Promise<void> {
  await consumeOrThrow(exportLimiter, userId);
}

export async function checkPermanentDeleteRateLimit(userId: string): Promise<void> {
  await consumeOrThrow(permanentDeleteLimiter, userId);
}

export async function resetPermanentDeleteRateLimit(userId: string): Promise<void> {
  await permanentDeleteLimiter.delete(userId).catch(() => undefined);
}

export function resetAllRateLimitersForTest(): void {
  // Only used in test helpers if needed
}

