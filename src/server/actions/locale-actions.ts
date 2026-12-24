'use server';

import { cookies } from 'next/headers';
import { LOCALE_COOKIE_NAME, normalizeLocale, type Locale } from '@/lib/i18n/config';

export async function setLocaleAction(rawLocale: Locale): Promise<{ ok: true; locale: Locale }> {
  const locale = normalizeLocale(rawLocale);
  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, locale, {
    httpOnly: true,
    secure: process.env['NODE_ENV'] === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return { ok: true, locale };
}
