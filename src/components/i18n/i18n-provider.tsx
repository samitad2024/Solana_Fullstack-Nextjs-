'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import type { Locale } from '@/lib/i18n/config';
import { am } from '@/lib/i18n/dictionaries/am';
import { en, type Dictionary } from '@/lib/i18n/dictionaries/en';
import { formatMessage } from '@/lib/i18n/helpers';
import { setLocaleAction } from '@/server/actions/locale-actions';

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  isSwitching: boolean;
  setLocale: (next: Locale) => void;
  fmt: (template: string, vars: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [override, setOverride] = useState<{ base: Locale; next: Locale } | null>(null);
  const [isSwitching, startTransition] = useTransition();

  const locale = override && override.base === initialLocale ? override.next : initialLocale;
  const dict = locale === 'am' ? am : en;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = dict.meta.title;
  }, [locale, dict.meta.title]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (next === locale) return;
      setOverride({ base: initialLocale, next });
      startTransition(async () => {
        await setLocaleAction(next);
        router.refresh();
      });
    },
    [locale, initialLocale, router],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dict,
      isSwitching,
      setLocale,
      fmt: formatMessage,
    }),
    [locale, dict, isSwitching, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'en',
      dict: en,
      isSwitching: false,
      setLocale: () => {},
      fmt: formatMessage,
    };
  }
  return ctx;
}
