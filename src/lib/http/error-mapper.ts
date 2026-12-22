import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { DomainError } from '@/domain/errors/DomainError';
import { RateLimitExceededError } from '@/infrastructure/security/rate-limit';
import { logger } from '@/lib/logger';

export class UnauthenticatedError extends Error {
  public readonly code: string;

  constructor(message = 'Authentication required.', code = 'AUTH_REQUIRED') {
    super(message);
    this.name = 'UnauthenticatedError';
    this.code = code;
  }
}

export class AuthInvalidCredentialsError extends Error {
  public readonly code = 'AUTH_INVALID_CREDENTIALS';

  constructor() {
    super('Invalid username or password.');
    this.name = 'AuthInvalidCredentialsError';
  }
}

export class AuthLockedError extends Error {
  public readonly code = 'AUTH_LOCKED';
  public readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    super(`Too many failed attempts. Try again in ${mins} minutes.`);
    this.name = 'AuthLockedError';
    this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
  }
}

export function mapErrorToStatus(err: unknown): number {
  if (err instanceof UnauthenticatedError || err instanceof AuthInvalidCredentialsError) {
    return 401;
  }
  if (err instanceof AuthLockedError || err instanceof RateLimitExceededError) {
    return 429;
  }
  if (err instanceof ZodError) {
    return 400;
  }
  if (err instanceof DomainError) {
    switch (err.code) {
      case 'VALIDATION_ERROR':
        return 400;
      case 'AUTHORIZATION_ERROR':
        return 403;
      case 'NOT_FOUND_ERROR':
        return 404;
      case 'CONFLICT_ERROR':
        return 409;
      case 'INVALID_STATE_ERROR':
        return 422;
    }
  }
  return 500;
}

export function mapErrorToResponse(
  err: unknown,
  requestId: string = crypto.randomUUID(),
): NextResponse {
  if (err instanceof AuthInvalidCredentialsError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: 401, headers: { 'x-request-id': requestId } },
    );
  }

  if (err instanceof UnauthenticatedError) {
    return NextResponse.json(
      { error: err.message, code: err.code, requestId },
      { status: 401, headers: { 'x-request-id': requestId } },
    );
  }

  if (err instanceof AuthLockedError || err instanceof RateLimitExceededError) {
    const retrySecs = err.retryAfterSeconds;
    const code = err instanceof AuthLockedError ? err.code : 'RATE_LIMITED';
    return NextResponse.json(
      { error: err.message, code, requestId },
      {
        status: 429,
        headers: {
          'Retry-After': String(retrySecs),
          'x-request-id': requestId,
        },
      },
    );
  }

  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_form';
      if (!fields[key]) {
        fields[key] = issue.message;
      }
    }
    const firstMsg = err.issues[0]?.message ?? 'Validation error.';
    return NextResponse.json(
      { error: firstMsg, code: 'VALIDATION_ERROR', fields, requestId },
      { status: 400, headers: { 'x-request-id': requestId } },
    );
  }

  if (err instanceof DomainError) {
    const status = mapErrorToStatus(err);
    return NextResponse.json(
      { error: err.message, code: err.code, requestId },
      { status, headers: { 'x-request-id': requestId } },
    );
  }

  logger.error({ err, requestId }, 'Unhandled server error');
  return NextResponse.json(
    {
      error: 'An unexpected internal error occurred. Please quote the request ID to support.',
      code: 'INTERNAL_ERROR',
      requestId,
    },
    { status: 500, headers: { 'x-request-id': requestId } },
  );
}

