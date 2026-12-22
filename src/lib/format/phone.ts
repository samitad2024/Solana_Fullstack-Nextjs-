import { ValidationError } from '@/domain/errors/DomainError';

export function normalizePhone(raw: string): string {
  const compact = raw.trim().replace(/[\s\-()]/g, '');

  if (/^\+251[79]\d{8}$/.test(compact)) {
    return compact;
  }
  if (/^251[79]\d{8}$/.test(compact)) {
    return `+${compact}`;
  }
  if (/^0[79]\d{8}$/.test(compact)) {
    return `+251${compact.slice(1)}`;
  }
  if (/^[79]\d{8}$/.test(compact)) {
    return `+251${compact}`;
  }

  throw new ValidationError(
    'Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.',
  );
}

