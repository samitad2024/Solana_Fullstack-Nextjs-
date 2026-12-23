'use client';

import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="card-elevated mx-auto mt-12 max-w-md p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-base font-bold tracking-tight text-[#0f1528]">
        Unable to load this view
      </h2>
      <p className="mt-1.5 text-[13px] text-slate-500">{error.message || 'Unexpected error.'}</p>
      <button type="button" onClick={() => reset()} className="btn-primary mt-6">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Try again</span>
      </button>
    </div>
  );
}
