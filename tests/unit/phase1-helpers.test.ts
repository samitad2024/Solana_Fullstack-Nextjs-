import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  DomainError,
  InvalidStateError,
  NotFoundError,
  ValidationError,
  AuthorizationError,
} from '@/domain/errors/DomainError';
import { todayInAddis } from '@/lib/format/date';
import { formatETB, Money } from '@/lib/format/money';
import { normalizePhone } from '@/lib/format/phone';

describe('Phase 1 Helpers (DomainError, Money, Timezone, Phone)', () => {
  it('BE-1-05/06: DomainError subclasses carry exact code and prototype chain', () => {
    const cases = [
      [new ValidationError('v'), 'VALIDATION_ERROR', ValidationError],
      [new AuthorizationError('a'), 'AUTHORIZATION_ERROR', AuthorizationError],
      [new NotFoundError('n'), 'NOT_FOUND_ERROR', NotFoundError],
      [new ConflictError('c'), 'CONFLICT_ERROR', ConflictError],
      [new InvalidStateError('s'), 'INVALID_STATE_ERROR', InvalidStateError],
    ] as const;

    for (const [err, code, Cls] of cases) {
      expect(err.code).toBe(code);
      expect(err instanceof DomainError).toBe(true);
      expect(err instanceof Cls).toBe(true);
    }
  });

  it('BE-1-07..11: Money arithmetic is exact and formats ETB properly', () => {
    expect(Money.add('0.1', '0.2')).toBe('0.30');
    expect(Money.sub('45000.00', '45000.00')).toBe('0.00');
    expect(Money.max('0.00', '-100.00')).toBe('0.00');
    expect(Money.fromInput('45,000.50')).toBe('45000.50');
    expect(() => Money.fromInput('45000.555')).toThrow(ValidationError);
    expect(formatETB('45000')).toBe('ETB 45,000.00');
  });

  it('BE-1-12: todayInAddis uses Africa/Addis_Ababa (UTC+3)', () => {
    const utcLate = new Date('2026-12-02T22:30:00Z');
    expect(todayInAddis(utcLate)).toBe('2026-12-03');
  });

  it('BE-1-13: normalizePhone canonicalizes Ethiopian phone variants', () => {
    expect(normalizePhone('0912345678')).toBe('+251912345678');
    expect(normalizePhone('+251912345678')).toBe('+251912345678');
    expect(normalizePhone('251912345678')).toBe('+251912345678');
    expect(normalizePhone('0912 345 678')).toBe('+251912345678');
  });
});

