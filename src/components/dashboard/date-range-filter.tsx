'use client';

import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, Loader2 } from 'lucide-react';
import type { AnalyticsRange } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';

export const ANALYTICS_RANGE_OPTIONS: ReadonlyArray<{
  key: AnalyticsRange;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: '30d',
    label: 'Last 30 Days',
    shortLabel: '30 Days',
    description: 'Daily over the last 30 days',
  },
  {
    key: '6m',
    label: 'Last 6 Months',
    shortLabel: '6 Months',
    description: 'Monthly over the last 6 months',
  },
  {
    key: '12m',
    label: 'Last 12 Months',
    shortLabel: '12 Months',
    description: 'Monthly over the last 12 months',
  },
  {
    key: 'yearly',
    label: 'Yearly',
    shortLabel: 'Yearly',
    description: 'Year-over-year historical totals',
  },
];

interface DateRangeFilterProps {
  value: AnalyticsRange;
  loading?: boolean;
  onChange: (nextRange: AnalyticsRange) => void;
}

export function DateRangeFilter({ value, loading = false, onChange }: DateRangeFilterProps) {
  const { dict, fmt } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selected =
    ANALYTICS_RANGE_OPTIONS.find((opt) => opt.key === value) ?? ANALYTICS_RANGE_OPTIONS[1]!;
  const selectedRangeText = dict.dashboard.ranges[selected.key];

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={fmt(dict.dashboard.dateRangeAria, { label: selectedRangeText.label })}
        className="inline-flex h-10 items-center gap-2.5 rounded-xl border border-[#e6eaf2] bg-white px-3.5 text-[13px] font-semibold text-[#0f1528] shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-slate-300 hover:bg-slate-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5138ee] focus-visible:ring-offset-2"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#5138ee]" aria-hidden="true" />
        ) : (
          <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
        )}
        <span>{selectedRangeText.label}</span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={dict.dashboard.selectDateRangeAria}
          className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-[#e6eaf2] bg-white p-1.5 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16)]"
        >
          {ANALYTICS_RANGE_OPTIONS.map((opt) => {
            const isSelected = opt.key === value;
            const text = dict.dashboard.ranges[opt.key];
            return (
              <li key={opt.key} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (opt.key !== value) {
                      onChange(opt.key);
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition ${
                    isSelected
                      ? 'bg-indigo-50 text-[#5138ee]'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold leading-tight">{text.label}</p>
                    <p
                      className={`mt-0.5 text-[11px] ${
                        isSelected ? 'text-indigo-600/80' : 'text-slate-400'
                      }`}
                    >
                      {text.description}
                    </p>
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
