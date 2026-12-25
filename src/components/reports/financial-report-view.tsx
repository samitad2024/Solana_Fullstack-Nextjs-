'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, CheckCircle2, Clock, Download, FileText, Loader2, XCircle } from 'lucide-react';
import { Pie, PieChart, Tooltip } from 'recharts';
import { toast } from 'sonner';
import type { Payment } from '@/domain/entities';
import type { FinancialReportScope } from '@/domain/ports';
import { useI18n } from '@/components/i18n/i18n-provider';
import { downloadCsvFile } from '@/lib/export/csv';
import { generateFinancialPdf } from '@/lib/export/financial-pdf';
import { formatETB, Money } from '@/lib/format/money';
import { translateErrorMessage, translatePaymentMethod } from '@/lib/i18n/helpers';
import { logExportAction } from '@/server/actions/report-actions';
import { StatusPill } from '@/components/ui/status-pill';

export interface VerifiedBreakdown {
  current: string;
  archived: string;
  cancelled: string;
  purged: string;
  grandTotal: string;
}

interface FinancialReportViewProps {
  payments: Payment[];
  verifiedTotal: string;
  pendingTotal: string;
  rejectedTotal: string;
  verifiedBreakdown: VerifiedBreakdown;
  scope: FinancialReportScope;
  from: string;
  to: string;
  todayDate: string;
  generatedBy: string;
  filterError?: string | null;
}

const PDF_SCOPE_LABELS: Record<FinancialReportScope, string> = {
  all: 'All Records (incl. Archived & Closed)',
  current: 'Current Trainees (Active & COC Ready)',
  archived: 'Archived Trainees Only',
};

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function percentShare(part: string, total: number): number {
  if (total <= 0) return 0;
  const val = Number(part);
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round((val / total) * 100);
}

interface BreakdownSliceDatum {
  name: string;
  value: number;
  amount: string;
  pct: number;
  fill: string;
}

function BreakdownTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0]?.payload as BreakdownSliceDatum | undefined;
  if (!entry || entry.value <= 0) return null;

  return (
    <div className="rounded-xl border border-[#e6eaf2] bg-white px-3 py-2 text-xs shadow-[0_8px_24px_rgba(15,21,40,0.12)]">
      <div className="flex items-center gap-2 font-semibold text-[#0f1528]">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: entry.fill }}
          aria-hidden="true"
        />
        <span>{entry.name}</span>
      </div>
      <p className="mt-1 font-mono font-bold text-[#0f1528] tabular-nums">
        {formatETB(entry.amount)}
        <span className="ml-1.5 text-[11px] font-medium text-slate-500">({entry.pct}%)</span>
      </p>
    </div>
  );
}

const PAGE_SIZE = 9;

export function FinancialReportView({
  payments,
  verifiedTotal,
  pendingTotal,
  rejectedTotal,
  verifiedBreakdown,
  scope,
  from,
  to,
  todayDate,
  generatedBy,
  filterError = null,
}: FinancialReportViewProps) {
  const { locale, dict, fmt } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [exportingKind, setExportingKind] = useState<'csv' | 'pdf' | null>(null);
  const [fromDate, setFromDate] = useState(from);
  const [toDate, setToDate] = useState(to);
  const [pageState, setPageState] = useState<{ base: Payment[]; page: number }>({
    base: payments,
    page: 1,
  });

  const totalPages = Math.max(1, Math.ceil(payments.length / PAGE_SIZE));
  const currentPage =
    pageState.base === payments ? Math.min(Math.max(1, pageState.page), totalPages) : 1;
  const startIdx = payments.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(payments.length, currentPage * PAGE_SIZE);
  const paginatedPayments = payments.slice((currentPage - 1) * PAGE_SIZE, endIdx);

  const weekStart = shiftIsoDate(todayDate, -6);
  const monthStart = `${todayDate.slice(0, 7)}-01`;

  const activePreset =
    !from && !to
      ? 'allTime'
      : from === todayDate && to === todayDate
        ? 'today'
        : from === weekStart && to === todayDate
          ? 'last7Days'
          : from === monthStart && to === todayDate
            ? 'thisMonth'
            : 'custom';

  const hasCancelled = Money.gt(verifiedBreakdown.cancelled, Money.zero());
  const hasPurged = Money.gt(verifiedBreakdown.purged, Money.zero());
  const grandTotalNum = Number(verifiedBreakdown.grandTotal);
  const currentPct = percentShare(verifiedBreakdown.current, grandTotalNum);
  const archivedPct = percentShare(verifiedBreakdown.archived, grandTotalNum);
  const cancelledPct = percentShare(verifiedBreakdown.cancelled, grandTotalNum);
  const purgedPct = percentShare(verifiedBreakdown.purged, grandTotalNum);

  const scopeLabels: Record<FinancialReportScope, string> = {
    all: dict.reports.financial.scopeAll,
    current: dict.reports.financial.scopeCurrent,
    archived: dict.reports.financial.scopeArchived,
  };

  function navigateWithFilters(
    nextFrom: string,
    nextTo: string,
    nextScope: FinancialReportScope,
  ) {
    const sp = new URLSearchParams();
    if (nextFrom) sp.set('from', nextFrom);
    if (nextTo) sp.set('to', nextTo);
    if (nextScope !== 'all') sp.set('scope', nextScope);
    const qs = sp.toString();
    startTransition(() => {
      router.replace(qs ? `/reports/financial?${qs}` : '/reports/financial');
    });
  }

  function applyPreset(preset: 'today' | 'last7Days' | 'thisMonth' | 'allTime') {
    if (preset === 'today') {
      setFromDate(todayDate);
      setToDate(todayDate);
      navigateWithFilters(todayDate, todayDate, scope);
      return;
    }
    if (preset === 'last7Days') {
      setFromDate(weekStart);
      setToDate(todayDate);
      navigateWithFilters(weekStart, todayDate, scope);
      return;
    }
    if (preset === 'thisMonth') {
      setFromDate(monthStart);
      setToDate(todayDate);
      navigateWithFilters(monthStart, todayDate, scope);
      return;
    }
    setFromDate('');
    setToDate('');
    navigateWithFilters('', '', scope);
  }

  function applyFilter(e: React.FormEvent) {
    e.preventDefault();
    if (fromDate && toDate && fromDate > toDate) {
      toast.error(dict.errors.invalidDateRange);
      return;
    }
    navigateWithFilters(fromDate, toDate, scope);
  }

  async function handleCsvExport() {
    setExportingKind('csv');
    try {
      const auditRes = await logExportAction('FINANCIAL', {
        format: 'CSV',
        from: from || null,
        to: to || null,
        scope,
        rowCount: payments.length,
      });
      if (!auditRes.ok) {
        toast.error(translateErrorMessage(dict, auditRes.error));
        return;
      }

      downloadCsvFile(
        `financial-report-${scope}-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          'Payment ID',
          'Receipt',
          'Trainee',
          'Code',
          'Trainee Status',
          'Date',
          'Method',
          'Status',
          'Amount (ETB)',
        ],
        payments.map((p) => [
          p.paymentId,
          p.receiptNumber,
          p.studentName ?? p.studentSnapshot?.fullName ?? '—',
          p.studentCode ?? p.studentSnapshot?.studentCode ?? '—',
          p.studentStatusAtDeletion === 'COC_COMPLETED' ? 'PURGED' : (p.studentStatus ?? '—'),
          p.paymentDate,
          p.paymentMethod,
          p.verificationStatus,
          p.paidAmount,
        ]),
      );
      toast.success(dict.reports.financial.csvExported);
    } finally {
      setExportingKind(null);
    }
  }

  async function handlePdfExport() {
    setExportingKind('pdf');
    try {
      const auditRes = await logExportAction('FINANCIAL', {
        format: 'PDF',
        from: from || null,
        to: to || null,
        scope,
        rowCount: payments.length,
      });
      if (!auditRes.ok) {
        toast.error(translateErrorMessage(dict, auditRes.error));
        return;
      }

      await generateFinancialPdf({
        generatedAt: new Date().toISOString(),
        generatedBy,
        periodLabel: from || to ? `${from || 'Start'} to ${to || 'Present'}` : 'All Time',
        scopeLabel: PDF_SCOPE_LABELS[scope],
        verifiedTotal,
        pendingTotal,
        rejectedTotal,
        verifiedBreakdown,
        payments,
      });
      toast.success(dict.reports.financial.pdfDownloaded);
    } finally {
      setExportingKind(null);
    }
  }

  const presetButtons: Array<{ key: 'today' | 'last7Days' | 'thisMonth' | 'allTime'; label: string }> = [
    { key: 'today', label: dict.reports.financial.presetToday },
    { key: 'last7Days', label: dict.reports.financial.presetLast7Days },
    { key: 'thisMonth', label: dict.reports.financial.presetThisMonth },
    { key: 'allTime', label: dict.reports.financial.presetAllTime },
  ];

  const scopeTabs: Array<{ key: FinancialReportScope; label: string }> = [
    { key: 'all', label: dict.reports.financial.scopeAll },
    { key: 'current', label: dict.reports.financial.scopeCurrent },
    { key: 'archived', label: dict.reports.financial.scopeArchived },
  ];

  const breakdownSegments = [
    {
      key: 'current',
      label: dict.reports.financial.breakdownCurrentLabel,
      hint: dict.reports.financial.breakdownCurrentHint,
      amount: verifiedBreakdown.current,
      pct: currentPct,
      fill: '#10b981',
      dotClass: 'bg-emerald-500',
      valueClass: 'text-emerald-700',
    },
    {
      key: 'archived',
      label: dict.reports.financial.breakdownArchivedLabel,
      hint: dict.reports.financial.breakdownArchivedHint,
      amount: verifiedBreakdown.archived,
      pct: archivedPct,
      fill: '#94a3b8',
      dotClass: 'bg-slate-400',
      valueClass: 'text-slate-700',
    },
    ...(hasCancelled
      ? [
          {
            key: 'cancelled',
            label: dict.reports.financial.breakdownCancelledLabel,
            hint: dict.reports.financial.breakdownCancelledHint,
            amount: verifiedBreakdown.cancelled,
            pct: cancelledPct,
            fill: '#f59e0b',
            dotClass: 'bg-amber-400',
            valueClass: 'text-amber-700',
          },
        ]
      : []),
    ...(hasPurged
      ? [
          {
            key: 'purged',
            label: dict.reports.financial.breakdownPurgedLabel,
            hint: dict.reports.financial.breakdownPurgedHint,
            amount: verifiedBreakdown.purged,
            pct: purgedPct,
            fill: '#818cf8',
            dotClass: 'bg-indigo-400',
            valueClass: 'text-indigo-700',
          },
        ]
      : []),
  ];

  const nonZeroChartData: BreakdownSliceDatum[] = breakdownSegments
    .filter((seg) => Number(seg.amount) > 0)
    .map((seg) => ({
      name: seg.label,
      value: Number(seg.amount),
      amount: seg.amount,
      pct: seg.pct,
      fill: seg.fill,
    }));

  const chartData: BreakdownSliceDatum[] =
    nonZeroChartData.length > 0
      ? nonZeroChartData
      : [
          {
            name: dict.reports.financial.breakdownGrandTotal,
            value: 1,
            amount: '0.00',
            pct: 0,
            fill: '#e2e8f0',
          },
        ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{dict.reports.financial.title}</h1>
          <p className="page-subtitle">
            {fmt(dict.reports.financial.subtitle, { count: payments.length })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exportingKind !== null}
            onClick={handleCsvExport}
            className="btn-secondary h-10 px-3.5"
          >
            {exportingKind === 'csv' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5138ee]" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>{dict.common.exportCsv}</span>
          </button>
          <button
            type="button"
            disabled={exportingKind !== null}
            onClick={handlePdfExport}
            title={locale === 'am' ? dict.common.pdfEnglishOnlyNote : undefined}
            className="btn-primary h-10"
          >
            {exportingKind === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileText className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{dict.common.exportPdf}</span>
          </button>
        </div>
      </div>

      {locale === 'am' && (
        <p className="text-[11px] text-slate-500">{dict.common.pdfEnglishOnlyNote}</p>
      )}

      {filterError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {translateErrorMessage(dict, filterError)}
        </div>
      )}

      {/* Clean Daily Filter Card: Scope tabs + Quick dates + Custom range */}
      <div className="card-elevated space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label={dict.reports.financial.scope}
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#e6eaf2] bg-[#f4f6fb] p-1"
          >
            {scopeTabs.map((tab) => {
              const active = scope === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => navigateWithFilters(from, to, tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#0f1528] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white/70 hover:text-[#0f1528]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {presetButtons.map((btn) => {
              const active = activePreset === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => applyPreset(btn.key)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#5138ee]/30 bg-indigo-50 text-[#5138ee]'
                      : 'border-[#e6eaf2] bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0f1528]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={applyFilter}
          className="flex flex-wrap items-end gap-3 border-t border-[#eef2f6] pt-3.5"
        >
          <div>
            <label htmlFor="financial-from-date" className="field-label">
              {dict.reports.financial.from}
            </label>
            <input
              id="financial-from-date"
              name="from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="input-field mt-1 h-9 px-3 font-mono text-xs"
            />
          </div>
          <div>
            <label htmlFor="financial-to-date" className="field-label">
              {dict.reports.financial.to}
            </label>
            <input
              id="financial-to-date"
              name="to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="input-field mt-1 h-9 px-3 font-mono text-xs"
            />
          </div>
          <button type="submit" disabled={isPending} className="btn-primary h-9 px-4 text-xs">
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{dict.common.apply}</span>
          </button>
          {(from || to || scope !== 'all') && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setFromDate('');
                setToDate('');
                startTransition(() => {
                  router.replace('/reports/financial');
                });
              }}
              className="btn-secondary h-9"
            >
              {dict.common.reset}
            </button>
          )}
        </form>
      </div>

      {/* Overview Grid: Stacked status cards (left) + Donut breakdown (right) */}
      <div
        className={`grid grid-cols-1 gap-4 transition-opacity lg:grid-cols-12 lg:items-stretch ${
          isPending ? 'opacity-65' : 'opacity-100'
        }`}
        aria-busy={isPending}
      >
        <div className="flex flex-col justify-between gap-3 lg:col-span-5">
          <div className="card-elevated machinery-border flex flex-1 items-center gap-3.5 px-4 py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80">
              <CheckCircle2 className="h-[19px] w-[19px]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-slate-600">
                {dict.reports.financial.verifiedRevenue}
              </p>
              <p className="truncate whitespace-nowrap font-mono text-lg font-bold tracking-tight text-emerald-600 tabular-nums">
                {formatETB(verifiedTotal)}
              </p>
              <p className="text-[11px] text-slate-500">
                {dict.reports.financial.verifiedHelper}
              </p>
            </div>
          </div>
          <div className="card-elevated machinery-border flex flex-1 items-center gap-3.5 px-4 py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100/80">
              <Clock className="h-[19px] w-[19px]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-slate-600">
                {dict.reports.financial.pendingUnverified}
              </p>
              <p className="truncate whitespace-nowrap font-mono text-lg font-bold tracking-tight text-amber-600 tabular-nums">
                {formatETB(pendingTotal)}
              </p>
              <p className="text-[11px] text-slate-500">
                {dict.reports.financial.pendingHelper}
              </p>
            </div>
          </div>
          <div className="card-elevated machinery-border flex flex-1 items-center gap-3.5 px-4 py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100/80">
              <XCircle className="h-[19px] w-[19px]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-slate-600">
                {dict.reports.financial.rejectedExcluded}
              </p>
              <p className="truncate whitespace-nowrap font-mono text-lg font-bold tracking-tight text-rose-600 tabular-nums">
                {formatETB(rejectedTotal)}
              </p>
              <p className="text-[11px] text-slate-500">
                {dict.reports.financial.rejectedHelper}
              </p>
            </div>
          </div>
        </div>

        {/* Where Confirmed Money Comes From (full split across selected dates) */}
        <section
          aria-label={dict.reports.financial.breakdownTitle}
          className="card-elevated flex flex-col justify-between p-5 lg:col-span-7"
        >
          <div>
            <h2 className="text-sm font-bold text-[#0f1528]">
              {dict.reports.financial.breakdownTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {dict.reports.financial.breakdownSubtitle}
            </p>
          </div>

          <div className="mt-4 flex flex-1 flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6">
            <div className="relative flex h-[184px] w-[184px] shrink-0 items-center justify-center">
              <PieChart width={184} height={184}>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={84}
                  paddingAngle={nonZeroChartData.length > 1 ? 2 : 0}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                />
                {nonZeroChartData.length > 0 && <Tooltip content={BreakdownTooltip} />}
              </PieChart>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  ETB
                </span>
                <span className="mt-0.5 max-w-full truncate font-mono text-[13px] font-bold text-[#0f1528] tabular-nums">
                  {Number(verifiedBreakdown.grandTotal).toLocaleString('en-US', {
                    maximumFractionDigits: 0,
                  })}
                </span>
              </div>
            </div>

            <div className="w-full min-w-0 flex-1">
              <ul className="divide-y divide-[#eef2f6]">
                {breakdownSegments.map((seg) => (
                  <li
                    key={seg.key}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#0f1528]">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${seg.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{seg.label}</span>
                      </div>
                      <p className="mt-0.5 pl-[18px] text-[11px] text-slate-500">{seg.hint}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5 text-right">
                      <span
                        className={`whitespace-nowrap font-mono text-sm font-bold tabular-nums ${seg.valueClass}`}
                      >
                        {formatETB(seg.amount)}
                      </span>
                      <span className="inline-flex min-w-[38px] justify-center rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-slate-600 tabular-nums">
                        {seg.pct}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-center justify-between gap-3 border-t border-[#e6eaf2] pt-2.5">
                <span className="text-xs font-semibold text-slate-600">
                  {dict.reports.financial.breakdownGrandTotal}
                </span>
                <span className="whitespace-nowrap font-mono text-sm font-bold text-[#0f1528] tabular-nums">
                  {formatETB(verifiedBreakdown.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Payments List Table */}
      <div
        className={`card-elevated overflow-hidden transition-opacity ${
          isPending ? 'opacity-65' : 'opacity-100'
        }`}
        aria-busy={isPending}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2f6] bg-[#fafbfd] px-5 py-3 text-xs">
          <span className="font-semibold text-[#0f1528]">
            {fmt(dict.reports.financial.tableCountLabel, {
              count: payments.length,
              scope: scopeLabels[scope],
            })}
          </span>
          <span className="font-mono font-medium text-slate-500 tabular-nums">
            {fmt(dict.reports.financial.tableConfirmedLabel, {
              amount: formatETB(verifiedTotal),
            })}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="table-head">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.paymentId}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.trainee}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.date}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.method}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.status}
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  {dict.reports.financial.amount}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[13px] text-slate-500">
                    {dict.reports.financial.empty}
                  </td>
                </tr>
              ) : (
                paginatedPayments.map((p) => (
                  <tr key={p.id} className="table-row">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0f1528]">
                      {p.paymentId}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#0f1528]">
                      <span>{p.studentName ?? p.studentSnapshot?.fullName ?? '—'}</span>
                      {p.studentStatusAtDeletion === 'COC_COMPLETED' && (
                        <span className="ml-1.5 inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {dict.reports.financial.purged}
                        </span>
                      )}
                      {p.studentStatus === 'ARCHIVED' && (
                        <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Archive className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          <span>{dict.enums.status.ARCHIVED}</span>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {p.paymentDate}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {translatePaymentMethod(dict, p.paymentMethod)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusPill status={p.verificationStatus} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#0f1528] tabular-nums">
                      {formatETB(p.paidAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6eaf2] bg-[#fafbfd] px-5 py-3 text-xs text-slate-500">
            <span className="font-mono font-medium tabular-nums">
              {fmt(dict.common.rangeOf, { start: startIdx, end: endIdx, total: payments.length })} ·{' '}
              {fmt(dict.common.pageOf, { page: currentPage, totalPages })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() =>
                  setPageState({ base: payments, page: Math.max(1, currentPage - 1) })
                }
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.previous}
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setPageState({ base: payments, page: Math.min(totalPages, currentPage + 1) })
                }
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.next}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
