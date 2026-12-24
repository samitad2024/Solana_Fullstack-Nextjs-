import { describe, expect, it } from 'vitest';
import { isLocale, normalizeLocale } from '@/lib/i18n/config';
import { am } from '@/lib/i18n/dictionaries/am';
import { en } from '@/lib/i18n/dictionaries/en';
import {
  formatMessage,
  translateErrorMessage,
  translateGender,
  translateMachinery,
  translatePaymentCategory,
  translatePaymentMethod,
  translateRole,
  translateStatus,
  translateTrendLabel,
} from '@/lib/i18n/helpers';

function collectKeysAndPlaceholders(obj: unknown, prefix = ''): Map<string, string[]> {
  const result = new Map<string, string[]>();
  if (Array.isArray(obj)) {
    result.set(prefix, [String(obj.length)]);
    return result;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'string') {
        const placeholders = Array.from(v.matchAll(/\{(\w+)\}/g), (m) => m[1] ?? '').sort();
        result.set(path, placeholders);
      } else {
        for (const [childKey, childVal] of collectKeysAndPlaceholders(v, path)) {
          result.set(childKey, childVal);
        }
      }
    }
  }
  return result;
}

describe('i18n configuration & dictionaries', () => {
  it('validates and normalizes locales safely', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('am')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(normalizeLocale('am')).toBe('am');
    expect(normalizeLocale('unknown')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
  });

  it('keeps en and am dictionaries in full key and placeholder parity', () => {
    const enMap = collectKeysAndPlaceholders(en);
    const amMap = collectKeysAndPlaceholders(am);

    expect(Array.from(amMap.keys()).sort()).toEqual(Array.from(enMap.keys()).sort());
    for (const [key, enPlaceholders] of enMap) {
      expect(amMap.get(key), `Placeholder mismatch at ${key}`).toEqual(enPlaceholders);
    }
  });

  it('interpolates placeholders and translates enums/errors', () => {
    expect(formatMessage(am.common.pageOf, { page: 2, totalPages: 5 })).toBe('ገጽ 2 ከ 5');
    expect(formatMessage('Hello {missing}', {})).toBe('Hello {missing}');

    expect(translateStatus(am, 'COC_READY')).toBe('ለCOC ዝግጁ');
    expect(translatePaymentMethod(am, 'TELEBIRR')).toBe('ቴሌብር');
    expect(translatePaymentCategory(am, 'FIRST_ROUND')).toBe('የመጀመሪያ ዙር');
    expect(translateGender(am, 'Female')).toBe('ሴት');
    expect(translateMachinery(am, 'Excavator')).toBe('ኤክስካቫተር');
    expect(translateRole(am, 'SUPER_ADMIN')).toBe('ዋና አስተዳዳሪ');

    expect(translateErrorMessage(am, 'Invalid username or password.')).toBe(
      am.errors.invalidCredentials,
    );
    expect(translateErrorMessage(am, 'Too many failed attempts. Try again in 15 minutes.')).toBe(
      'በጣም ብዙ ያልተሳኩ ሙከራዎች። ከ 15 ደቂቃዎች በኋላ እንደገና ይሞክሩ።',
    );
    expect(translateErrorMessage(am, 'Custom backend message')).toBe('Custom backend message');

    expect(
      translateTrendLabel(
        am,
        {
          current: 5,
          previous: 0,
          delta: 5,
          percentageChange: null,
          direction: 'up',
          comparisonLabel: 'vs prev',
        },
        'count',
      ),
    ).toBe('+5 አዲስ');
  });
});
