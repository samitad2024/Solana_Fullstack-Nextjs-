import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import type { RequestAuditMeta } from '@/application/use-cases/shared/auditContext';
import { AuthorizationError } from '@/domain/errors/DomainError';
import { env } from '@/env';

export function getRequestAuditMeta(req: NextRequest | Request): RequestAuditMeta & { requestId: string } {
  const headers = req.headers;
  const requestId = headers.get('x-request-id')?.trim() || crypto.randomUUID();
  const forwardedFor = headers.get('x-forwarded-for');
  const ipAddress =
    forwardedFor?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    '127.0.0.1';
  const userAgent = headers.get('user-agent')?.slice(0, 255) ?? null;

  return {
    requestId,
    ipAddress,
    userAgent,
  };
}

export function assertSameOrigin(req: NextRequest | Request): void {
  const origin = req.headers.get('origin');
  if (!origin) {
    return;
  }
  const appOrigin = new URL(env.APP_URL).origin;
  const host = req.headers.get('host');
  const allowedOrigins = new Set<string>([appOrigin]);
  if (host) {
    allowedOrigins.add(`http://${host}`);
    allowedOrigins.add(`https://${host}`);
  }
  if (!allowedOrigins.has(origin)) {
    throw new AuthorizationError('Cross-origin request rejected.');
  }
}

