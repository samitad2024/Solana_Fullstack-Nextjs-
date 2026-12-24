'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Plus,
  Scale,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { AnalyticsRange, DashboardAnalytics as DashboardAnalyticsData } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { RegisterStudentDialog } from '@/components/students/register-student-dialog';
import { LinkPendingIcon } from '@/components/ui/link-pending-indicator';
import { StatCard } from '@/components/ui/stat-card';
import { formatETB } from '@/lib/format/money';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { DashboardAnalytics } from './dashboard-analytics';
import { DateRangeFilter } from './date-range-filter';

interface OperationsDashboardProps {
  initialData: DashboardAnalyticsData;
  canViewFinancial: boolean;
  provisionalCode: string;
}

export function OperationsDashboard({
  initialData,
  canViewFinancial,
  provisionalCode,
}: OperationsDashboardProps) {
  const { dict, fmt } = useI18n();
  const [range, setRange] = useState<AnalyticsRange>(initialData.range);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [cacheState, setCacheState] = useState<{
    base: DashboardAnalyticsData;
    entries: Partial<Record<AnalyticsRange, DashboardAnalyticsData>>;
  }>({
    base: initialData,
    entries: { [initialData.range]: initialData },
  });
  const [loadingRange, setLoadingRange] = useState<AnalyticsRange | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const cache = useMemo(
    () =>
      cacheState.base === initialData
        ? cacheState.entries
        : { [initialData.range]: initialData },
    [cacheState, initialData],
  );
  const analytics = cache[range] ?? initialData;
  const { summary } = analytics;
  const isLoading = loadingRange !== null;

  const sparklines = useMemo(
    () => ({
      totalTrainees: analytics.people.map((p) => p.totalTrainees),
      activeRoster: analytics.people.map((p) => p.activeRoster),
      cocReady: analytics.people.map((p) => p.cocReady),
      pendingApprovals: analytics.people.map((p) => p.pendingApprovals),
      verifiedCollected: analytics.financial?.map((f) => f.verifiedCollected) ?? [],
      outstandingBalance: analytics.financial?.map((f) => f.outstandingBalance) ?? [],
    }),
    [analytics],
  );

  function syncUrlRange(nextRange: AnalyticsRange) {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextRange === '6m') {
      url.searchParams.delete('range');
    } else {
      url.searchParams.set('range', nextRange);
    }
    window.history.replaceState(null, '', url.pathname + url.search);
  }

  async function handleRangeChange(nextRange: AnalyticsRange) {
    setFetchError(null);
    if (cache[nextRange]) {
      setRange(nextRange);
      syncUrlRange(nextRange);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingRange(nextRange);

    try {
      const res = await fetch(`/api/v1/analytics?range=${encodeURIComponent(nextRange)}`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(
          body?.error ? translateErrorMessage(dict, body.error) : dict.errors.failedLoadAnalytics,
        );
      }
      const data = (await res.json()) as DashboardAnalyticsData;
      setCacheState((prev) => ({
        base: initialData,
        entries: {
          ...(prev.base === initialData ? prev.entries : { [initialData.range]: initialData }),
          [nextRange]: data,
        },
      }));
      setRange(nextRange);
      syncUrlRange(nextRange);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setFetchError(
        err instanceof Error
          ? translateErrorMessage(dict, err.message)
          : dict.errors.unableRefreshDashboard,
      );
    } finally {
      setLoadingRange((prev) => (prev === nextRange ? null : prev));
    }
  }

  const verifiedSubtext =
    summary.verifiedCollected &&
    summary.allTimeVerifiedCollected !== null &&
    Math.abs(summary.allTimeVerifiedCollected - summary.verifiedCollected.current) > 0.005
      ? fmt(dict.dashboard.allTime, { amount: formatETB(summary.allTimeVerifiedCollected) })
      : undefined;

  return (
    <div className="space-y-6">
      {/* Page Title & Global Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f1528] sm:text-[26px]">
            {dict.dashboard.title}
          </h1>
          <p className="mt-1 text-[13px] text-slate-500">{dict.dashboard.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangeFilter
            value={range}
            loading={isLoading}
            onChange={(next) => void handleRangeChange(next)}
          />
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0f1528] px-4 text-[13px] font-semibold text-white shadow-[0_2px_6px_rgba(15,21,40,0.18)] transition hover:bg-[#1b2442] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5138ee] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{dict.dashboard.registerTrainee}</span>
          </button>
        </div>
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
        >
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => setFetchError(null)}
            className="font-semibold underline underline-offset-2 hover:text-rose-900"
          >
            {dict.common.dismiss}
          </button>
        </div>
      )}

      {/* Row 1: Operational KPI Cards */}
      <section
        aria-label={dict.dashboard.operationalKpisAria}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label={dict.dashboard.totalTrainees}
          value={summary.totalTrainees.current.toLocaleString('en-US')}
          icon={Users}
          accentClass="text-[#5138ee]"
          iconContainerClass="bg-indigo-50 ring-1 ring-indigo-100/80"
          trend={summary.totalTrainees}
          sparklineData={sparklines.totalTrainees}
          sparklineColor="#5138ee"
          href="/students"
          loading={isLoading}
        />
        <StatCard
          label={dict.dashboard.activeRoster}
          value={summary.activeRoster.current.toLocaleString('en-US')}
          icon={CheckCircle2}
          accentClass="text-blue-600"
          iconContainerClass="bg-blue-50 ring-1 ring-blue-100/80"
          trend={summary.activeRoster}
          sparklineData={sparklines.activeRoster}
          sparklineColor="#2563eb"
          href="/students?status=ACTIVE"
          loading={isLoading}
        />
        <StatCard
          label={dict.dashboard.cocReady}
          value={summary.cocReady.current.toLocaleString('en-US')}
          icon={ShieldCheck}
          accentClass="text-emerald-600"
          iconContainerClass="bg-emerald-50 ring-1 ring-emerald-100/80"
          trend={summary.cocReady}
          sparklineData={sparklines.cocReady}
          sparklineColor="#10b981"
          href="/students?status=COC_READY"
          loading={isLoading}
        />
        <StatCard
          label={dict.dashboard.pendingApprovals}
          value={summary.pendingApprovals.current.toLocaleString('en-US')}
          {...(canViewFinancial && summary.pendingApprovalsAmount !== null
            ? { subtext: formatETB(summary.pendingApprovalsAmount) }
            : {})}
          icon={Clock}
          accentClass="text-amber-600"
          iconContainerClass="bg-amber-50 ring-1 ring-amber-100/80"
          trend={summary.pendingApprovals}
          invertTrendSentiment
          sparklineData={sparklines.pendingApprovals}
          sparklineColor="#f59e0b"
          href="/verification"
          loading={isLoading}
        />
      </section>

      {/* Row 2: Financial KPI Cards (SUPER_ADMIN only — strictly current trainees) */}
      {canViewFinancial && summary.verifiedCollected && summary.outstandingBalance && (
        <section aria-label={dict.dashboard.financialKpisAria} className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#0f1528]">
                {dict.dashboard.moneySnapshotTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {dict.dashboard.moneySnapshotSubtitle}
              </p>
            </div>
            <Link
              href="/reports/financial"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#5138ee] transition hover:bg-indigo-50"
            >
              <span>{dict.dashboard.openFinancialReport}</span>
              <LinkPendingIcon spinnerClassName="h-3.5 w-3.5">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </LinkPendingIcon>
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <StatCard
              layout="wide"
              label={dict.dashboard.totalVerifiedCollected}
              value={formatETB(summary.verifiedCollected.current)}
              {...(verifiedSubtext ? { subtext: verifiedSubtext } : {})}
              icon={Wallet}
              iconContainerClass="bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80"
              trend={summary.verifiedCollected}
              trendKind="currency"
              sparklineData={sparklines.verifiedCollected}
              sparklineColor="#059669"
              href="/reports/financial?scope=current"
              loading={isLoading}
            />
            <StatCard
              layout="wide"
              label={dict.dashboard.totalOutstandingBalance}
              value={formatETB(summary.outstandingBalance.current)}
              icon={Scale}
              iconContainerClass="bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80"
              trend={summary.outstandingBalance}
              trendKind="currency"
              invertTrendSentiment
              sparklineData={sparklines.outstandingBalance}
              sparklineColor="#6366f1"
              href="/students?financialStatus=UNPAID"
              loading={isLoading}
            />
          </div>
        </section>
      )}

      {/* Analytics Panels */}
      <DashboardAnalytics
        analytics={analytics}
        canViewFinancial={canViewFinancial}
        loading={isLoading}
      />

      <RegisterStudentDialog
        open={registerOpen}
        provisionalCode={provisionalCode}
        onClose={() => setRegisterOpen(false)}
      />
    </div>
  );
}
