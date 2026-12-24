import 'server-only';
import { cookies } from 'next/headers';
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from './config';
import { am } from './dictionaries/am';
import { en, type Dictionary } from './dictionaries/en';

export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  return normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
}

export function getDictionaryForLocale(locale: Locale): Dictionary {
  return locale === 'am' ? am : en;
}

export async function getDictionary(): Promise<{ locale: Locale; dict: Dictionary }> {
  const locale = await getLocale();
  return { locale, dict: getDictionaryForLocale(locale) };
}
