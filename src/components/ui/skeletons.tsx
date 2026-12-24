'use client';

import { Loader2 } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';

function LoadingPill({ label }: { label?: string }) {
  const { dict } = useI18n();
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#e6eaf2] bg-white px-3.5 text-xs font-semibold text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5138ee]" aria-hidden="true" />
      <span>{label ?? dict.common.processing}</span>
    </div>
  );
}

export function DashboardShellSkeleton() {
  return (
    <div className="flex min-h-screen bg-[#f4f6fb]">
      <div className="hidden h-screen w-[252px] shrink-0 bg-[#0f1528] p-4 lg:flex lg:flex-col lg:gap-6">
        <div className="flex items-center gap-3 border-b border-white/[0.07] pb-4">
          <div className="h-9 w-9 animate-pulse rounded-xl bg-white/15" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-28 animate-pulse rounded bg-white/15" />
            <div className="h-2.5 w-20 animate-pulse rounded bg-white/10" />
          </div>
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-xl bg-white/[0.07]" />
          ))}
        </div>
        <div className="mt-2 space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-xl bg-white/[0.05]" />
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center border-b border-[#e6eaf2] bg-white/95 px-4 sm:px-6 lg:px-8">
          <div className="h-4 w-56 animate-pulse rounded bg-slate-200/80" />
        </div>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          <div className="flex min-h-[50vh] items-center justify-center">
            <LoadingPill />
          </div>
        </main>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingDashboard}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-72 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill label={dict.common.loadingDashboard} />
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

export function StudentsSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-5" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-72 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill label={dict.common.loadingTable} />
      </div>
      <div className="card-elevated flex flex-wrap gap-2.5 p-3.5">
        <div className="h-9 min-w-[230px] flex-1 animate-pulse rounded-xl bg-slate-100" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-9 w-28 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
      <TableSkeleton rows={6} />
    </div>
  );
}

export function StudentDetailSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="card-elevated flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
        <div className="space-y-2.5">
          <div className="h-4 w-28 animate-pulse rounded bg-slate-200/70" />
          <div className="h-7 w-64 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-48 animate-pulse rounded bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="card-elevated h-[82px] animate-pulse bg-white/80 p-4" />
        ))}
      </div>
      <div className="card-elevated h-[220px] animate-pulse bg-white/80 p-6" />
      <TableSkeleton rows={4} />
    </div>
  );
}

export function VerificationSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-5" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-72 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="card-elevated h-[196px] animate-pulse bg-white/80 p-6" />
        ))}
      </div>
    </div>
  );
}

export function FinancialReportSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-64 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="card-elevated h-[126px] animate-pulse bg-white/80 p-5" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="card-elevated h-[84px] animate-pulse bg-white/80 p-4" />
          ))}
        </div>
        <div className="card-elevated h-[276px] animate-pulse bg-white/80 p-5 lg:col-span-7" />
      </div>
      <TableSkeleton rows={5} />
    </div>
  );
}

export function COCRosterSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-60 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="card-elevated h-[86px] animate-pulse bg-white/80 p-4" />
      <TableSkeleton rows={6} />
    </div>
  );
}

export function AuditTrailSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-5" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-40 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-64 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <TableSkeleton rows={8} />
    </div>
  );
}

export function UsersSettingsSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="space-y-6" aria-busy="true" aria-label={dict.common.loadingTable}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-64 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="card-elevated h-[88px] animate-pulse bg-white/80 p-5" />
      <div className="card-elevated h-[196px] animate-pulse bg-white/80 p-6" />
      <TableSkeleton rows={3} />
    </div>
  );
}

export function AccountSettingsSkeleton() {
  const { dict } = useI18n();
  return (
    <div className="mx-auto max-w-xl space-y-6" aria-busy="true" aria-label={dict.common.processing}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-slate-200/80" />
          <div className="h-4 w-64 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <LoadingPill />
      </div>
      <div className="card-elevated h-[168px] animate-pulse bg-white/80 p-6" />
      <div className="card-elevated h-[340px] animate-pulse bg-white/80 p-6" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  const { dict } = useI18n();
  return (
    <div
      className="card-elevated overflow-hidden"
      aria-busy="true"
      aria-label={dict.common.loadingTable}
    >
      <div className="border-b border-[#eef2f6] bg-[#f8f9fc] px-5 py-3.5">
        <div className="h-3 w-40 animate-pulse rounded bg-slate-200/80" />
      </div>
      <div className="divide-y divide-[#eef2f6]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="h-4 w-28 animate-pulse rounded bg-slate-200/80" />
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200/70" />
            <div className="hidden h-4 w-24 animate-pulse rounded bg-slate-200/60 sm:block" />
            <div className="h-4 w-20 animate-pulse rounded bg-slate-200/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
