'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { dict, fmt } = useI18n();

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4">
      <div className="card-elevated w-full max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold tracking-tight text-[#0f1528]">
          {dict.errors.globalTitle}
        </h1>
        <p className="mt-2 text-[13px] text-slate-500">{dict.errors.globalDescription}</p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-slate-400">
            {fmt(dict.errors.reference, { digest: error.digest })}
          </p>
        )}
        <button type="button" onClick={() => reset()} className="btn-primary mt-6">
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>{dict.common.tryAgain}</span>
        </button>
      </div>
    </main>
  );
}
