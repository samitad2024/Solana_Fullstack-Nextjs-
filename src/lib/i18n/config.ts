export type Locale = 'en' | 'am';

export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_COOKIE_NAME = 'solana_locale';
export const SUPPORTED_LOCALES: ReadonlyArray<Locale> = ['en', 'am'];

export function isLocale(value: unknown): value is Locale {
  return value === 'en' || value === 'am';
}

export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
