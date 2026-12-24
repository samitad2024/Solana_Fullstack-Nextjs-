'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { dict } = useI18n();

  return (
    <div className="card-elevated mx-auto mt-12 max-w-md p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-base font-bold tracking-tight text-[#0f1528]">
        {dict.errors.dashboardTitle}
      </h2>
      <p className="mt-1.5 text-[13px] text-slate-500">
        {error.message || dict.errors.unexpected}
      </p>
      <button type="button" onClick={() => reset()} className="btn-primary mt-6">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{dict.common.tryAgain}</span>
      </button>
    </div>
  );
}
