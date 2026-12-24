'use client';

import { Globe } from 'lucide-react';
import { useI18n } from './i18n-provider';

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, dict, isSwitching, setLocale } = useI18n();

  return (
    <div
      role="group"
      aria-label={dict.common.language}
      className={`inline-flex h-9 items-center gap-0.5 rounded-xl border border-[#e6eaf2] bg-[#f4f6fb] p-0.5 ${className}`}
    >
      <Globe className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 text-slate-400 sm:block" aria-hidden="true" />
      <button
        type="button"
        disabled={isSwitching}
        aria-pressed={locale === 'en'}
        aria-label={dict.common.english}
        onClick={() => setLocale('en')}
        className={`h-7 rounded-[9px] px-2 text-[11px] font-bold tracking-[0.03em] transition ${
          locale === 'en'
            ? 'bg-white text-[#0f1528] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
            : 'text-slate-500 hover:text-[#0f1528]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        disabled={isSwitching}
        aria-pressed={locale === 'am'}
        aria-label={dict.common.amharic}
        onClick={() => setLocale('am')}
        className={`h-7 rounded-[9px] px-2 text-[11.5px] font-bold transition ${
          locale === 'am'
            ? 'bg-[#5138ee] text-white shadow-[0_2px_6px_rgba(81,56,238,0.28)]'
            : 'text-slate-500 hover:text-[#0f1528]'
        }`}
      >
        አማ
      </button>
    </div>
  );
}
