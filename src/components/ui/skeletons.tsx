'use client';

import { useI18n } from '@/components/i18n/i18n-provider';

export function DashboardSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingDashboard}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-72 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <div className="h-10 w-44 animate-pulse rounded-xl bg-slate-200/80" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card-elevated h-[126px] animate-pulse bg-white/80 p-5" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="card-elevated h-[112px] animate-pulse bg-white/80 p-5" />
        <div className="card-elevated h-[112px] animate-pulse bg-white/80 p-5" />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <div className="card-elevated h-[360px] animate-pulse bg-white/80 p-5" />
        <div className="card-elevated h-[360px] animate-pulse bg-white/80 p-5" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  const { dict } = useI18n();
  return (
    <div className="card-minimal overflow-hidden" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="divide-y divide-slate-200">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 p-4">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}

