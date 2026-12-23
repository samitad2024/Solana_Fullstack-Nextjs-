'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { BarChart3, Loader2, Lock, TrendingUp, Users, Wallet } from 'lucide-react';
import type {
  AnalyticsRange,
  DashboardAnalytics,
  FinancialMetricKey,
  PeopleMetricKey,
} from '@/domain/entities';
import { formatETB } from '@/lib/format/money';

type AnalyticsTab = 'people' | 'financial';
type ChartType = 'line' | 'bar';

interface MetricConfig<K extends string> {
  key: K;
  label: string;
  color: string;
  summaryMode: 'latest' | 'sum';
}

const RANGE_OPTIONS: ReadonlyArray<{
  key: AnalyticsRange;
  label: string;
  description: string;
}> = [
  { key: '30d', label: '30 Days', description: 'Daily over the last 30 days' },
  { key: '6m', label: '6 Months', description: 'Monthly over the last 6 months' },
  { key: '12m', label: '12 Months', description: 'Monthly over the last 12 months' },
  { key: 'yearly', label: 'Yearly', description: 'Year-over-year historical totals' },
];

const RANGE_META: Record<AnalyticsRange, { label: string; description: string }> = {
  '30d': { label: '30 Days', description: 'Daily over the last 30 days' },
  '6m': { label: '6 Months', description: 'Monthly over the last 6 months' },
  '12m': { label: '12 Months', description: 'Monthly over the last 12 months' },
  yearly: { label: 'Yearly', description: 'Year-over-year historical totals' },
};

const PEOPLE_METRICS: ReadonlyArray<MetricConfig<PeopleMetricKey>> = [
  { key: 'totalTrainees', label: 'Total Trainees', color: '#0f172a', summaryMode: 'latest' },
  { key: 'activeRoster', label: 'Active Roster', color: '#2563eb', summaryMode: 'latest' },
  { key: 'cocReady', label: 'COC Ready', color: '#7c3aed', summaryMode: 'latest' },
  { key: 'pendingApprovals', label: 'Pending Approvals', color: '#d97706', summaryMode: 'latest' },
];

const FINANCIAL_METRICS: ReadonlyArray<MetricConfig<FinancialMetricKey>> = [
  { key: 'verifiedCollected', label: 'Verified Collected', color: '#059669', summaryMode: 'sum' },
  {
    key: 'outstandingBalance',
    label: 'Outstanding Balance',
    color: '#dc2626',
    summaryMode: 'latest',
  },
];

function formatCompactTick(value: number): string {
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    const m = value / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = value / 1_000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function formatMetricValue(value: number, isFinancial: boolean): string {
  return isFinancial ? formatETB(value) : value.toLocaleString('en-US');
}

function computeNiceYTicks(
  rows: Array<Record<string, string | number>>,
  metrics: ReadonlyArray<MetricConfig<string>>,
  isFinancial: boolean,
): number[] {
  let maxVal = 0;
  for (const row of rows) {
    for (const metric of metrics) {
      const val = Number(row[metric.key] ?? 0);
      if (Number.isFinite(val) && val > maxVal) {
        maxVal = val;
      }
    }
  }

  const targetTop = isFinancial ? (maxVal > 0 ? maxVal * 1.12 : 1000) : Math.max(4, maxVal + 1);
  const rawStep = targetTop / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;

  const niceFactors = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const factor = niceFactors.find((f) => f >= normalized) ?? 10;
  let step = factor * magnitude;

  if (!isFinancial) {
    step = Math.max(1, Math.ceil(step));
  }

  return [0, step, step * 2, step * 3, step * 4];
}

function toggleSelection<K extends string>(current: K[], key: K): K[] {
  if (current.includes(key)) {
    return current.length > 1 ? current.filter((item) => item !== key) : current;
  }
  return [...current, key];
}

function AnalyticsTooltip({
  active,
  payload,
  isFinancial,
}: TooltipContentProps<number, string> & { isFinancial: boolean }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const firstRow = payload[0]?.payload as { fullLabel?: string; label?: string } | undefined;
  const heading = firstRow?.fullLabel ?? firstRow?.label ?? '';

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-md">
      <p className="mb-1.5 border-b border-slate-100 pb-1 font-semibold text-slate-900">
        {heading}
      </p>
      <ul className="space-y-1">
        {payload.map((entry) => {
          const numericVal =
            typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          return (
            <li
              key={String(entry.dataKey ?? entry.name)}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-600">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? '#0f172a' }}
                  aria-hidden="true"
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-slate-900">
                {formatMetricValue(numericVal, isFinancial)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface DashboardAnalyticsProps {
  initialData: DashboardAnalytics;
  canViewFinancial: boolean;
}

export function DashboardAnalytics({ initialData, canViewFinancial }: DashboardAnalyticsProps) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('people');
  const [range, setRange] = useState<AnalyticsRange>(initialData.range);
  const [cache, setCache] = useState<Partial<Record<AnalyticsRange, DashboardAnalytics>>>({
    [initialData.range]: initialData,
  });
  const [loadingRange, setLoadingRange] = useState<AnalyticsRange | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [chartTypeByTab, setChartTypeByTab] = useState<Record<AnalyticsTab, ChartType>>({
    people: 'line',
    financial: 'bar',
  });

  const [selectedPeopleMetrics, setSelectedPeopleMetrics] = useState<PeopleMetricKey[]>([
    'totalTrainees',
    'activeRoster',
    'cocReady',
    'pendingApprovals',
  ]);
  const [selectedFinancialMetrics, setSelectedFinancialMetrics] = useState<FinancialMetricKey[]>([
    'verifiedCollected',
    'outstandingBalance',
  ]);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const activeData = cache[range] ?? initialData;
  const isFinancialTab = activeTab === 'financial' && canViewFinancial;
  const currentChartType = chartTypeByTab[activeTab];
  const currentRangeMeta = RANGE_META[range];

  const activeMetrics = useMemo(() => {
    if (isFinancialTab) {
      return FINANCIAL_METRICS.filter((m) => selectedFinancialMetrics.includes(m.key));
    }
    return PEOPLE_METRICS.filter((m) => selectedPeopleMetrics.includes(m.key));
  }, [isFinancialTab, selectedFinancialMetrics, selectedPeopleMetrics]);

  const allMetricsForTab = isFinancialTab ? FINANCIAL_METRICS : PEOPLE_METRICS;
  const chartRows: Array<Record<string, string | number>> = useMemo(() => {
    const source = isFinancialTab ? (activeData.financial ?? []) : activeData.people;
    return source.map((row) => ({ ...row }));
  }, [activeData, isFinancialTab]);

  const yTicks = useMemo(
    () => computeNiceYTicks(chartRows, activeMetrics, isFinancialTab),
    [chartRows, activeMetrics, isFinancialTab],
  );
  const yMax = yTicks[yTicks.length - 1] ?? 4;

  async function handleRangeChange(nextRange: AnalyticsRange) {
    setFetchError(null);
    if (cache[nextRange]) {
      setRange(nextRange);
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
        throw new Error(body?.error ?? 'Failed to load analytics data.');
      }
      const data = (await res.json()) as DashboardAnalytics;
      setCache((prev) => ({ ...prev, [nextRange]: data }));
      setRange(nextRange);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setFetchError(err instanceof Error ? err.message : 'Unable to refresh analytics.');
    } finally {
      setLoadingRange((prev) => (prev === nextRange ? null : prev));
    }
  }

  function toggleMetric(key: string) {
    if (isFinancialTab) {
      setSelectedFinancialMetrics((prev) => toggleSelection(prev, key as FinancialMetricKey));
    } else {
      setSelectedPeopleMetrics((prev) => toggleSelection(prev, key as PeopleMetricKey));
    }
  }

  function selectAllMetricsForTab() {
    if (isFinancialTab) {
      setSelectedFinancialMetrics(FINANCIAL_METRICS.map((m) => m.key));
    } else {
      setSelectedPeopleMetrics(PEOPLE_METRICS.map((m) => m.key));
    }
  }

  function computeSummaryValue(metric: MetricConfig<string>): number {
    if (chartRows.length === 0) return 0;
    if (metric.summaryMode === 'sum') {
      return chartRows.reduce((acc, row) => acc + Number(row[metric.key] ?? 0), 0);
    }
    const last = chartRows[chartRows.length - 1];
    return Number(last?.[metric.key] ?? 0);
  }

  function renderSharedAxesAndTooltip(cursorStyle: Record<string, string | number>) {
    return (
      <>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: '#64748b' }}
          tickLine={false}
          tickMargin={10}
          padding={{ left: 20, right: 20 }}
          axisLine={{ stroke: '#cbd5e1' }}
          minTickGap={18}
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#64748b' }}
          tickLine={false}
          tickMargin={8}
          axisLine={false}
          width={isFinancialTab ? 58 : 40}
          allowDecimals={!isFinancialTab}
          domain={[0, yMax]}
          ticks={yTicks}
          tickFormatter={formatCompactTick}
        />
        <Tooltip
          cursor={cursorStyle}
          content={(props) => (
            <AnalyticsTooltip
              {...(props as TooltipContentProps<number, string>)}
              isFinancial={isFinancialTab}
            />
          )}
        />
      </>
    );
  }

  return (
    <section aria-label="Operations Analytics" className="card-minimal machinery-border p-5">
      {/* Top row: Tabs + Controls */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3">
          <div
            role="tablist"
            aria-label="Analytics categories"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1"
          >
            <button
              id="tab-people"
              type="button"
              role="tab"
              aria-selected={activeTab === 'people'}
              aria-controls="panel-analytics"
              onClick={() => setActiveTab('people')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'people'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>People Analytics</span>
            </button>

            {canViewFinancial ? (
              <button
                id="tab-financial"
                type="button"
                role="tab"
                aria-selected={activeTab === 'financial'}
                aria-controls="panel-analytics"
                onClick={() => setActiveTab('financial')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === 'financial'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Financial Analytics</span>
              </button>
            ) : (
              <button
                id="tab-financial"
                type="button"
                role="tab"
                aria-selected={false}
                aria-disabled="true"
                disabled
                title="Restricted to Super Administrator"
                className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-slate-400"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Financial Analytics</span>
              </button>
            )}
          </div>

          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {isFinancialTab ? 'Financial Performance (ETB)' : 'Trainee & Verification Trends'}
            </h2>
            <p className="text-xs text-slate-500">
              {isFinancialTab
                ? `Verified collections and outstanding trainee balances · ${currentRangeMeta.description}`
                : `Historical roster counts and pending approval queue · ${currentRangeMeta.description}`}
            </p>
          </div>
        </div>

        {/* Right controls: Chart type + Date range */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Chart type"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setChartTypeByTab((prev) => ({ ...prev, [activeTab]: 'line' }))}
              aria-pressed={currentChartType === 'line'}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                currentChartType === 'line'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Line</span>
            </button>
            <button
              type="button"
              onClick={() => setChartTypeByTab((prev) => ({ ...prev, [activeTab]: 'bar' }))}
              aria-pressed={currentChartType === 'bar'}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                currentChartType === 'bar'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bar</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Date range"
            className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            {RANGE_OPTIONS.map((opt) => {
              const selected = range === opt.key;
              const isLoading = loadingRange === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void handleRangeChange(opt.key)}
                  aria-pressed={selected}
                  disabled={loadingRange !== null && !selected}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 disabled:opacity-60'
                  }`}
                >
                  {isLoading && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Metric selectors & Chart */}
      <div
        id="panel-analytics"
        role="tabpanel"
        aria-labelledby={isFinancialTab ? 'tab-financial' : 'tab-people'}
        className="mt-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Metric selectors"
          >
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Metrics
            </span>
            {allMetricsForTab.map((metric) => {
              const isActive = activeMetrics.some((m) => m.key === metric.key);
              const summaryVal = computeSummaryValue(metric);
              return (
                <button
                  key={metric.key}
                  type="button"
                  onClick={() => toggleMetric(metric.key)}
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition ${
                    isActive
                      ? 'border-slate-300 bg-slate-50 font-semibold text-slate-900'
                      : 'border-slate-200 bg-white font-medium text-slate-500 opacity-70 hover:opacity-100'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: isActive ? metric.color : '#cbd5e1' }}
                    aria-hidden="true"
                  />
                  <span>{metric.label}</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {formatMetricValue(summaryVal, isFinancialTab)}
                  </span>
                </button>
              );
            })}

            {activeMetrics.length < allMetricsForTab.length && (
              <button
                type="button"
                onClick={selectAllMetricsForTab}
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
              >
                Select all
              </button>
            )}
          </div>

          <span className="font-mono text-[11px] text-slate-400">
            {isFinancialTab
              ? 'Period sum (Collected) · Snapshot (Balance)'
              : 'Point-in-time snapshot'}
          </span>
        </div>

        {fetchError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
          >
            {fetchError}
          </div>
        )}

        <div
          className={`h-80 w-full transition-opacity ${loadingRange ? 'opacity-60' : 'opacity-100'}`}
          role="img"
          aria-label={
            isFinancialTab
              ? 'Financial analytics chart in ETB'
              : 'People analytics chart showing trainee and approval counts'
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            {currentChartType === 'line' ? (
              <LineChart data={chartRows} margin={{ top: 16, right: 20, left: 4, bottom: 8 }}>
                {renderSharedAxesAndTooltip({ stroke: '#cbd5e1', strokeWidth: 1 })}
                {activeMetrics.map((metric) => (
                  <Line
                    key={metric.key}
                    type="linear"
                    dataKey={metric.key}
                    name={metric.label}
                    stroke={metric.color}
                    strokeWidth={2.25}
                    dot={false}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: '#ffffff', fill: metric.color }}
                  />
                ))}
              </LineChart>
            ) : (
              <BarChart data={chartRows} margin={{ top: 16, right: 20, left: 4, bottom: 8 }}>
                {renderSharedAxesAndTooltip({ fill: '#f1f5f9' })}
                {activeMetrics.map((metric) => (
                  <Bar
                    key={metric.key}
                    dataKey={metric.key}
                    name={metric.label}
                    fill={metric.color}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="sr-only">
          <table>
            <caption>
              {isFinancialTab ? 'Financial Analytics' : 'People Analytics'} (
              {currentRangeMeta.label})
            </caption>
            <thead>
              <tr>
                <th>Period</th>
                {activeMetrics.map((m) => (
                  <th key={m.key}>{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chartRows.map((row) => (
                <tr key={String(row.key)}>
                  <td>{String(row.fullLabel)}</td>
                  {activeMetrics.map((m) => (
                    <td key={m.key}>
                      {formatMetricValue(Number(row[m.key] ?? 0), isFinancialTab)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
