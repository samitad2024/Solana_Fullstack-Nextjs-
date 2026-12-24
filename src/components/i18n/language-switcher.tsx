'use client';

import { Globe, Loader2 } from 'lucide-react';
import { useI18n } from './i18n-provider';

export function LanguageSwitcher({
  className = '',
  variant = 'light',
  size = 'default',
  showIcon = true,
}: {
  className?: string;
  variant?: 'light' | 'dark';
  size?: 'default' | 'compact';
  showIcon?: boolean;
}) {
  const { locale, dict, isSwitching, setLocale } = useI18n();
  const isDark = variant === 'dark';
  const isCompact = size === 'compact';

  return (
    <div
      role="group"
      aria-label={dict.common.language}
      className={`inline-flex items-center gap-0.5 border p-0.5 ${
        isCompact ? 'h-7 rounded-lg' : 'h-9 rounded-xl'
      } ${
        isDark ? 'border-white/[0.09] bg-white/[0.05]' : 'border-[#e6eaf2] bg-[#f4f6fb]'
      } ${className}`}
    >
      {showIcon &&
        (isSwitching ? (
          <Loader2
            className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 shrink-0 animate-spin text-[#5138ee] sm:block"
            aria-hidden="true"
          />
        ) : (
          <Globe
            className="ml-1.5 mr-0.5 hidden h-3.5 w-3.5 shrink-0 text-slate-400 sm:block"
            aria-hidden="true"
          />
        ))}
      <button
        type="button"
        disabled={isSwitching}
        aria-pressed={locale === 'en'}
        aria-label={dict.common.english}
        onClick={() => setLocale('en')}
        className={`font-bold tracking-[0.03em] transition ${
          isCompact
            ? 'h-[22px] rounded-[6px] px-2 text-[10.5px]'
            : 'h-7 rounded-[9px] px-2 text-[11px]'
        } ${
          locale === 'en'
            ? isDark
              ? 'bg-[#5138ee] text-white shadow-[0_2px_6px_rgba(81,56,238,0.4)]'
              : 'bg-white text-[#0f1528] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
            : isDark
              ? 'text-slate-400 hover:text-white'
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
        className={`font-bold transition ${
          isCompact
            ? 'h-[22px] rounded-[6px] px-2 text-[10.5px]'
            : 'h-7 rounded-[9px] px-2 text-[11.5px]'
        } ${
          locale === 'am'
            ? 'bg-[#5138ee] text-white shadow-[0_2px_6px_rgba(81,56,238,0.4)]'
            : isDark
              ? 'text-slate-400 hover:text-white'
              : 'text-slate-500 hover:text-[#0f1528]'
        }`}
      >
        አማ
      </button>
    </div>
  );
}
