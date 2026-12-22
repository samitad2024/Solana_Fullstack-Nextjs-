import Decimal from 'decimal.js-light';
import { ValidationError } from '@/domain/errors/DomainError';

export type MoneyInput = string | number | Decimal | { toString(): string };

const MONEY_INPUT_REGEX = /^\d+(\.\d{1,2})?$/;

function toDec(value: MoneyInput): Decimal {
  if (value instanceof Decimal) {
    return value;
  }
  const str = typeof value === 'number' ? String(value) : value.toString().trim();
  return new Decimal(str);
}

export const Money = {
  zero(): string {
    return '0.00';
  },

  fromInput(raw: string | number): string {
    const cleaned = String(raw).trim().replace(/,/g, '');
    if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
      throw new ValidationError('Validation Error: Enter a valid positive amount.');
    }
    if (!MONEY_INPUT_REGEX.test(cleaned)) {
      throw new ValidationError('Validation Error: Amount cannot have more than 2 decimal places.');
    }
    return new Decimal(cleaned).toFixed(2);
  },

  fromPrisma(value: MoneyInput | null | undefined): string {
    if (value === null || value === undefined) {
      return '0.00';
    }
    return toDec(value).toFixed(2);
  },

  add(a: MoneyInput, b: MoneyInput): string {
    return toDec(a).plus(toDec(b)).toFixed(2);
  },

  sub(a: MoneyInput, b: MoneyInput): string {
    return toDec(a).minus(toDec(b)).toFixed(2);
  },

  max(a: MoneyInput, b: MoneyInput): string {
    const da = toDec(a);
    const db = toDec(b);
    return (da.gte(db) ? da : db).toFixed(2);
  },

  min(a: MoneyInput, b: MoneyInput): string {
    const da = toDec(a);
    const db = toDec(b);
    return (da.lte(db) ? da : db).toFixed(2);
  },

  isZero(value: MoneyInput): boolean {
    return toDec(value).isZero();
  },

  gt(a: MoneyInput, b: MoneyInput): boolean {
    return toDec(a).gt(toDec(b));
  },

  gte(a: MoneyInput, b: MoneyInput): boolean {
    return toDec(a).gte(toDec(b));
  },

  lt(a: MoneyInput, b: MoneyInput): boolean {
    return toDec(a).lt(toDec(b));
  },

  lte(a: MoneyInput, b: MoneyInput): boolean {
    return toDec(a).lte(toDec(b));
  },

  eq(a: MoneyInput, b: MoneyInput): boolean {
    return toDec(a).eq(toDec(b));
  },

  toFixed2(value: MoneyInput): string {
    return toDec(value).toFixed(2);
  },
} as const;

const etbNumberFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatETB(value: MoneyInput): string {
  const num = Number(toDec(value).toFixed(2));
  return `ETB ${etbNumberFormatter.format(num)}`;
}

