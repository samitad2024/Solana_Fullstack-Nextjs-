import { ZodError } from 'zod';
import { DomainError, type DomainErrorCode } from '@/domain/errors/DomainError';

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: string;
      code: DomainErrorCode | 'AUTH_ERROR' | 'INTERNAL_ERROR';
      fields?: Record<string, string>;
    };

export function toActionError<T>(err: unknown): ActionResult<T> {
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const k = issue.path.join('.') || '_form';
      if (!fields[k]) fields[k] = issue.message;
    }
    return {
      ok: false,
      error: err.issues[0]?.message ?? 'Validation error.',
      code: 'VALIDATION_ERROR',
      fields,
    };
  }

  if (err instanceof DomainError) {
    return {
      ok: false,
      error: err.message,
      code: err.code,
    };
  }

  console.error('[ActionError]', err);

  return {
    ok: false,
    error: 'An unexpected error occurred while processing your request. Please try again.',
    code: 'INTERNAL_ERROR',
  };
}
