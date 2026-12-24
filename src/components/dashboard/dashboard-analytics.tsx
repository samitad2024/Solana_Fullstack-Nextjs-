'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import {
  BarChart3,
  ChevronDown,
  LayoutGrid,
  Lock,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  DashboardAnalytics as DashboardAnalyticsData,
  FinancialMetricKey,
  PeopleMetricKey,
} from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatETB } from '@/lib/format/money';
import type { Dictionary } from '@/lib/i18n/dictionaries/en';
import { ANALYTICS_RANGE_OPTIONS } from './date-range-filter';

type ViewMode = 'overview' | 'people' | 'financial';
type ChartType = 'line' | 'bar';
type FinancialFilter = 'both' | 'collected' | 'outstanding';
type PeopleDropdownChoice = PeopleMetricKey | 'all';

interface MetricConfig<K extends string> {
  key: K;
  label: string;
  color: string;
  summaryMode: 'latest' | 'sum';
}

export const PEOPLE_METRICS: ReadonlyArray<MetricConfig<PeopleMetricKey>> = [
  { key: 'totalTrainees', label: 'Total Trainees', color: '#5138ee', summaryMode: 'latest' },
  { key: 'activeRoster', label: 'Active Roster', color: '#2563eb', summaryMode: 'latest' },
  { key: 'cocReady', label: 'COC Ready', color: '#10b981', summaryMode: 'latest' },
  { key: 'pendingApprovals', label: 'Pending Approvals', color: '#f59e0b', summaryMode: 'latest' },
];

export const FINANCIAL_METRICS: ReadonlyArray<MetricConfig<FinancialMetricKey>> = [
  { key: 'verifiedCollected', label: 'Verified Collected', color: '#059669', summaryMode: 'sum' },
  {
    key: 'outstandingBalance',
    label: 'Outstanding Balance',
    color: '#6366f1',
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
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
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

  const targetTop = isFinancial ? (maxVal > 0 ? maxVal * 1.16 : 1000) : Math.max(4, maxVal * 1.2 + 1);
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

function getPeopleMetricLabel(dict: Dictionary, key: PeopleMetricKey): string {
  switch (key) {
    case 'totalTrainees':
      return dict.dashboard.totalTrainees;
    case 'activeRoster':
      return dict.dashboard.activeRoster;
    case 'cocReady':
      return dict.dashboard.cocReady;
    case 'pendingApprovals':
      return dict.dashboard.pendingApprovals;
  }
}

function getFinancialMetricLabel(dict: Dictionary, key: FinancialMetricKey): string {
  return key === 'verifiedCollected'
    ? dict.dashboard.financialPanel.verifiedCollected
    : dict.dashboard.financialPanel.outstandingBalance;
}

function CustomTooltip({
  active,
  payload,
  isFinancial,
  collectedShareLabel,
}: TooltipContentProps<number, string> & { isFinancial: boolean; collectedShareLabel: string }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const firstRow = payload[0]?.payload as
    | {
        fullLabel?: string;
        label?: string;
        verifiedCollected?: number;
        outstandingBalance?: number;
      }
    | undefined;
  const heading = firstRow?.fullLabel ?? firstRow?.label ?? '';

  let sharePct: number | null = null;
  if (isFinancial && payload.length === 2 && firstRow) {
    const collected = Number(firstRow.verifiedCollected ?? 0);
    const outstanding = Number(firstRow.outstandingBalance ?? 0);
    const total = collected + outstanding;
    if (total > 0) {
      sharePct = Math.round((collected / total) * 100);
    }
  }

  return (
    <div className="min-w-[180px] rounded-xl border border-[#e6eaf2] bg-white px-3.5 py-2.5 text-xs shadow-[0_12px_28px_-8px_rgba(15,23,42,0.18)]">
      <p className="mb-1.5 border-b border-slate-100 pb-1.5 font-semibold text-[#0f1528]">
        {heading}
      </p>
      <ul className="space-y-1.5">
        {payload.map((entry) => {
          const numericVal =
            typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
          return (
            <li
              key={String(entry.dataKey ?? entry.name)}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-2 text-slate-600">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color ?? '#5138ee' }}
                  aria-hidden="true"
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-[#0f1528] tabular-nums">
                {formatMetricValue(numericVal, isFinancial)}
              </span>
            </li>
          );
        })}
      </ul>
      {sharePct !== null && (
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
          <span>{collectedShareLabel}</span>
          <span className="font-mono font-semibold text-emerald-600">{sharePct}%</span>
        </div>
      )}
    </div>
  );
}

function ChartTypeToggle({
  value,
  onChange,
  label,
  lineLabel,
  barLabel,
}: {
  value: ChartType;
  onChange: (next: ChartType) => void;
  label: string;
  lineLabel: string;
  barLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex h-8 items-center rounded-lg border border-[#e6eaf2] bg-[#f4f6fb] p-0.5"
    >
      <button
        type="button"
        onClick={() => onChange('line')}
        aria-pressed={value === 'line'}
        aria-label={lineLabel}
        title={lineLabel}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
          value === 'line'
            ? 'bg-white text-[#5138ee] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onChange('bar')}
        aria-pressed={value === 'bar'}
        aria-label={barLabel}
        title={barLabel}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
          value === 'bar'
            ? 'bg-white text-[#5138ee] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
            : 'text-slate-500 hover:text-slate-800'
        }`}
      >
        <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

interface PeoplePanelProps {
  analytics: DashboardAnalyticsData;
  chartType: ChartType;
  onChartTypeChange: (next: ChartType) => void;
  selectedMetrics: PeopleMetricKey[];
  onSelectedMetricsChange: (next: PeopleMetricKey[]) => void;
  expanded: boolean;
  loading: boolean;
}

function PeopleAnalyticsPanel({
  analytics,
  chartType,
  onChartTypeChange,
  selectedMetrics,
  onSelectedMetricsChange,
  expanded,
  loading,
}: PeoplePanelProps) {
  const { dict, fmt } = useI18n();
  const rows: Array<Record<string, string | number>> = useMemo(
    () => analytics.people.map((row) => ({ ...row })),
    [analytics.people],
  );

  const localizedMetrics = useMemo(
    () => PEOPLE_METRICS.map((m) => ({ ...m, label: getPeopleMetricLabel(dict, m.key) })),
    [dict],
  );

  const activeMetrics = useMemo(
    () => localizedMetrics.filter((m) => selectedMetrics.includes(m.key)),
    [localizedMetrics, selectedMetrics],
  );

  const yTicks = useMemo(
    () => computeNiceYTicks(rows, activeMetrics, false),
    [rows, activeMetrics],
  );
  const yMax = yTicks[yTicks.length - 1] ?? 4;

  const dropdownValue: PeopleDropdownChoice =
    selectedMetrics.length === 1 ? selectedMetrics[0]! : 'all';

  const singleMetric = activeMetrics.length === 1 ? activeMetrics[0]! : null;
  const showPointLabels = singleMetric !== null && rows.length <= 12;
  const rangeMeta = ANALYTICS_RANGE_OPTIONS.find((r) => r.key === analytics.range);
  const rangeText = rangeMeta ? dict.dashboard.ranges[rangeMeta.key] : null;

  function handleDropdownChange(choice: PeopleDropdownChoice) {
    if (choice === 'all') {
      onSelectedMetricsChange(PEOPLE_METRICS.map((m) => m.key));
    } else {
      onSelectedMetricsChange([choice]);
    }
  }

  function latestValueFor(key: PeopleMetricKey): number {
    const last = rows[rows.length - 1];
    return Number(last?.[key] ?? 0);
  }

  return (
    <article
      aria-label={dict.dashboard.peoplePanel.title}
      className={`card-elevated flex min-w-0 flex-col p-5 transition-opacity ${
        loading ? 'opacity-65' : 'opacity-100'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-tight text-[#0f1528]">
            {dict.dashboard.peoplePanel.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {dict.dashboard.peoplePanel.subtitle}
            {expanded && rangeText ? ` · ${rangeText.description}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative inline-flex items-center">
            <label
              htmlFor="people-metric-select"
              className="mr-1.5 text-xs font-medium text-slate-500"
            >
              {dict.dashboard.peoplePanel.metricLabel}
            </label>
            <div className="relative">
              <select
                id="people-metric-select"
                value={dropdownValue}
                onChange={(e) => handleDropdownChange(e.target.value as PeopleDropdownChoice)}
                className="h-8 appearance-none rounded-lg border border-[#e6eaf2] bg-white pl-2.5 pr-7 text-xs font-semibold text-[#0f1528] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 focus:border-[#5138ee] focus:outline-none focus:ring-2 focus:ring-[#5138ee]/15"
              >
                {localizedMetrics.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
                <option value="all">{dict.dashboard.peoplePanel.allMetrics}</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
            </div>
          </div>

          <ChartTypeToggle
            value={chartType}
            onChange={onChartTypeChange}
            label={dict.dashboard.peoplePanel.chartTypeAria}
            lineLabel={dict.dashboard.chartTypes.line}
            barLabel={dict.dashboard.chartTypes.bar}
          />
        </div>
      </div>

      {/* Inline legend or interactive multi-metric chips when expanded */}
      {expanded ? (
        <div
          className="mt-4 flex flex-wrap items-center gap-2"
          role="group"
          aria-label={dict.dashboard.peoplePanel.filterMetricsAria}
        >
          {localizedMetrics.map((metric) => {
            const active = selectedMetrics.includes(metric.key);
            return (
              <button
                key={metric.key}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectedMetricsChange(toggleSelection(selectedMetrics, metric.key))}
                className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  active
                    ? 'border-slate-300 bg-slate-50 font-semibold text-[#0f1528]'
                    : 'border-[#e6eaf2] bg-white font-medium text-slate-400 hover:text-slate-700'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? metric.color : '#cbd5e1' }}
                  aria-hidden="true"
                />
                <span>{metric.label}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {latestValueFor(metric.key).toLocaleString('en-US')}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {activeMetrics.map((metric) => (
            <span
              key={metric.key}
              className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-600"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: metric.color }}
                aria-hidden="true"
              />
              <span>{metric.label}</span>
            </span>
          ))}
        </div>
      )}

      <div
        className={`mt-4 w-full min-w-0 ${expanded ? 'h-[330px]' : 'h-[272px]'}`}
        role="img"
        aria-label={dict.dashboard.peoplePanel.chartAria}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {chartType === 'bar' ? (
            <BarChart data={rows} margin={{ top: 18, right: 16, left: -6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={38}
                allowDecimals={false}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ fill: '#f4f6fb' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial={false}
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              {activeMetrics.map((metric) => (
                <Bar
                  key={metric.key}
                  dataKey={metric.key}
                  name={metric.label}
                  fill={metric.color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={singleMetric ? 38 : 22}
                >
                  {showPointLabels && (
                    <LabelList
                      dataKey={metric.key}
                      position="top"
                      style={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                    />
                  )}
                </Bar>
              ))}
            </BarChart>
          ) : singleMetric ? (
            <AreaChart data={rows} margin={{ top: 22, right: 20, left: -6, bottom: 4 }}>
              <defs>
                <linearGradient id={`people-grad-${singleMetric.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={singleMetric.color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={singleMetric.color} stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                padding={{ left: 16, right: 16 }}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={38}
                allowDecimals={false}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial={false}
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey={singleMetric.key}
                name={singleMetric.label}
                stroke={singleMetric.color}
                strokeWidth={2.5}
                fill={`url(#people-grad-${singleMetric.key})`}
                dot={
                  rows.length <= 12
                    ? {
                        r: 4,
                        fill: '#ffffff',
                        stroke: singleMetric.color,
                        strokeWidth: 2.25,
                      }
                    : false
                }
                activeDot={{
                  r: 6,
                  fill: singleMetric.color,
                  stroke: '#ffffff',
                  strokeWidth: 2.5,
                }}
              >
                {showPointLabels && (
                  <LabelList
                    dataKey={singleMetric.key}
                    position="top"
                    offset={10}
                    style={{ fontSize: 11, fill: '#1e293b', fontWeight: 600 }}
                  />
                )}
              </Area>
            </AreaChart>
          ) : (
            <LineChart data={rows} margin={{ top: 18, right: 20, left: -6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                padding={{ left: 16, right: 16 }}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={38}
                allowDecimals={false}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial={false}
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              {activeMetrics.map((metric) => (
                <Line
                  key={metric.key}
                  type="monotone"
                  dataKey={metric.key}
                  name={metric.label}
                  stroke={metric.color}
                  strokeWidth={2.25}
                  dot={
                    rows.length <= 12
                      ? { r: 3, fill: '#ffffff', stroke: metric.color, strokeWidth: 2 }
                      : false
                  }
                  activeDot={{ r: 5, fill: metric.color, stroke: '#ffffff', strokeWidth: 2 }}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="sr-only">
        <table>
          <caption>
            {fmt(dict.dashboard.peoplePanel.tableCaption, {
              range: rangeText?.shortLabel ?? analytics.range,
            })}
          </caption>
          <thead>
            <tr>
              <th>{dict.dashboard.peoplePanel.period}</th>
              {activeMetrics.map((m) => (
                <th key={m.key}>{m.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row.key)}>
                <td>{String(row.fullLabel)}</td>
                {activeMetrics.map((m) => (
                  <td key={m.key}>{Number(row[m.key] ?? 0).toLocaleString('en-US')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

interface FinancialPanelProps {
  analytics: DashboardAnalyticsData;
  chartType: ChartType;
  onChartTypeChange: (next: ChartType) => void;
  filter: FinancialFilter;
  onFilterChange: (next: FinancialFilter) => void;
  expanded: boolean;
  loading: boolean;
}

function FinancialAnalyticsPanel({
  analytics,
  chartType,
  onChartTypeChange,
  filter,
  onFilterChange,
  expanded,
  loading,
}: FinancialPanelProps) {
  const { dict, fmt } = useI18n();
  const rows: Array<Record<string, string | number>> = useMemo(
    () => (analytics.financial ?? []).map((row) => ({ ...row })),
    [analytics.financial],
  );

  const localizedFinancialMetrics = useMemo(
    () => FINANCIAL_METRICS.map((m) => ({ ...m, label: getFinancialMetricLabel(dict, m.key) })),
    [dict],
  );

  const activeMetrics = useMemo(() => {
    if (filter === 'collected') {
      return localizedFinancialMetrics.filter((m) => m.key === 'verifiedCollected');
    }
    if (filter === 'outstanding') {
      return localizedFinancialMetrics.filter((m) => m.key === 'outstandingBalance');
    }
    return [...localizedFinancialMetrics];
  }, [filter, localizedFinancialMetrics]);

  const yTicks = useMemo(
    () => computeNiceYTicks(rows, activeMetrics, true),
    [rows, activeMetrics],
  );
  const yMax = yTicks[yTicks.length - 1] ?? 1000;
  const singleMetric = activeMetrics.length === 1 ? activeMetrics[0]! : null;
  const rangeMeta = ANALYTICS_RANGE_OPTIONS.find((r) => r.key === analytics.range);
  const rangeText = rangeMeta ? dict.dashboard.ranges[rangeMeta.key] : null;

  const filterButtons: ReadonlyArray<{ key: FinancialFilter; label: string }> = [
    { key: 'both', label: dict.dashboard.financialPanel.both },
    { key: 'collected', label: dict.dashboard.financialPanel.collected },
    { key: 'outstanding', label: dict.dashboard.financialPanel.outstanding },
  ];

  const periodCollectedSum = useMemo(
    () => rows.reduce((sum, row) => sum + Number(row.verifiedCollected ?? 0), 0),
    [rows],
  );
  const latestOutstanding = Number(rows[rows.length - 1]?.outstandingBalance ?? 0);

  return (
    <article
      aria-label={dict.dashboard.financialPanel.title}
      className={`card-elevated flex min-w-0 flex-col p-5 transition-opacity ${
        loading ? 'opacity-65' : 'opacity-100'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-tight text-[#0f1528]">
            {dict.dashboard.financialPanel.title}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {dict.dashboard.financialPanel.subtitle}
            {expanded && rangeText ? ` · ${rangeText.description}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={dict.dashboard.financialPanel.filterAria}
            className="inline-flex h-8 items-center rounded-lg border border-[#e6eaf2] bg-[#f4f6fb] p-0.5"
          >
            {filterButtons.map((btn) => {
              const active = filter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => onFilterChange(btn.key)}
                  aria-pressed={active}
                  className={`h-7 rounded-md px-2.5 text-[11.5px] font-semibold transition ${
                    active
                      ? 'bg-[#5138ee] text-white shadow-[0_2px_6px_rgba(81,56,238,0.3)]'
                      : 'text-slate-600 hover:text-[#0f1528]'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <ChartTypeToggle
            value={chartType}
            onChange={onChartTypeChange}
            label={dict.dashboard.financialPanel.chartTypeAria}
            lineLabel={dict.dashboard.chartTypes.line}
            barLabel={dict.dashboard.chartTypes.bar}
          />
        </div>
      </div>

      {/* Clean Legend (+ period summary when expanded) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {localizedFinancialMetrics.map((metric) => {
            const visible = activeMetrics.some((m) => m.key === metric.key);
            return (
              <span
                key={metric.key}
                className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium transition ${
                  visible ? 'text-slate-600' : 'text-slate-400 line-through'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: visible ? metric.color : '#cbd5e1' }}
                  aria-hidden="true"
                />
                <span>{metric.label}</span>
              </span>
            );
          })}
        </div>

        {expanded && (
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500">
            <span>
              {dict.dashboard.financialPanel.periodCollected}{' '}
              <strong className="font-semibold text-emerald-700">
                {formatETB(periodCollectedSum)}
              </strong>
            </span>
            <span>
              {dict.dashboard.financialPanel.latestBalance}{' '}
              <strong className="font-semibold text-[#5138ee]">
                {formatETB(latestOutstanding)}
              </strong>
            </span>
          </div>
        )}
      </div>

      <div
        className={`mt-4 w-full min-w-0 ${expanded ? 'h-[330px]' : 'h-[272px]'}`}
        role="img"
        aria-label={dict.dashboard.financialPanel.chartAria}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {chartType === 'bar' ? (
            <BarChart
              data={rows}
              barGap={6}
              margin={{ top: 18, right: 16, left: 2, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={54}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ fill: '#f4f6fb' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              {activeMetrics.map((metric) => (
                <Bar
                  key={metric.key}
                  dataKey={metric.key}
                  name={metric.label}
                  fill={metric.color}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={singleMetric ? 40 : 28}
                />
              ))}
            </BarChart>
          ) : singleMetric ? (
            <AreaChart data={rows} margin={{ top: 20, right: 20, left: 2, bottom: 4 }}>
              <defs>
                <linearGradient id={`fin-grad-${singleMetric.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={singleMetric.color} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={singleMetric.color} stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                padding={{ left: 16, right: 16 }}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={54}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey={singleMetric.key}
                name={singleMetric.label}
                stroke={singleMetric.color}
                strokeWidth={2.5}
                fill={`url(#fin-grad-${singleMetric.key})`}
                dot={
                  rows.length <= 12
                    ? { r: 3.5, fill: '#ffffff', stroke: singleMetric.color, strokeWidth: 2 }
                    : false
                }
                activeDot={{ r: 5.5, fill: singleMetric.color, stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <LineChart data={rows} margin={{ top: 20, right: 20, left: 2, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={10}
                padding={{ left: 16, right: 16 }}
                axisLine={{ stroke: '#e2e8f0' }}
                minTickGap={20}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                tickLine={false}
                tickMargin={8}
                axisLine={false}
                width={54}
                domain={[0, yMax]}
                ticks={yTicks}
                tickFormatter={formatCompactTick}
              />
              <Tooltip
                cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={(props) => (
                  <CustomTooltip
                    {...(props as TooltipContentProps<number, string>)}
                    isFinancial
                    collectedShareLabel={dict.dashboard.financialPanel.collectedShare}
                  />
                )}
              />
              {activeMetrics.map((metric) => (
                <Line
                  key={metric.key}
                  type="monotone"
                  dataKey={metric.key}
                  name={metric.label}
                  stroke={metric.color}
                  strokeWidth={2.25}
                  dot={
                    rows.length <= 12
                      ? { r: 3.5, fill: '#ffffff', stroke: metric.color, strokeWidth: 2 }
                      : false
                  }
                  activeDot={{ r: 5.5, fill: metric.color, stroke: '#ffffff', strokeWidth: 2 }}
                />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>

      <div className="sr-only">
        <table>
          <caption>
            {fmt(dict.dashboard.financialPanel.tableCaption, {
              range: rangeText?.shortLabel ?? analytics.range,
            })}
          </caption>
          <thead>
            <tr>
              <th>{dict.dashboard.financialPanel.period}</th>
              {activeMetrics.map((m) => (
                <th key={m.key}>{m.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row.key)}>
                <td>{String(row.fullLabel)}</td>
                {activeMetrics.map((m) => (
                  <td key={m.key}>{formatETB(Number(row[m.key] ?? 0))}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}

interface DashboardAnalyticsProps {
  analytics: DashboardAnalyticsData;
  canViewFinancial: boolean;
  loading?: boolean;
}

export function DashboardAnalytics({
  analytics,
  canViewFinancial,
  loading = false,
}: DashboardAnalyticsProps) {
  const { dict } = useI18n();
  const [viewMode, setViewMode] = useState<ViewMode>(canViewFinancial ? 'overview' : 'people');
  const [peopleChartType, setPeopleChartType] = useState<ChartType>('line');
  const [financialChartType, setFinancialChartType] = useState<ChartType>('bar');
  const [selectedPeopleMetrics, setSelectedPeopleMetrics] = useState<PeopleMetricKey[]>([
    'totalTrainees',
  ]);
  const [financialFilter, setFinancialFilter] = useState<FinancialFilter>('both');

  const resolvedView: ViewMode = canViewFinancial ? viewMode : 'people';

  return (
    <section aria-label={dict.dashboard.analyticsAria} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={dict.dashboard.analyticsTabsAria}
          className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl border border-[#e6eaf2] bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          {canViewFinancial && (
            <button
              id="tab-overview"
              type="button"
              role="tab"
              aria-selected={resolvedView === 'overview'}
              onClick={() => setViewMode('overview')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                resolvedView === 'overview'
                  ? 'bg-gradient-to-r from-[#4e37ec] to-[#6348f5] text-white shadow-[0_4px_12px_-3px_rgba(81,56,238,0.5)]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#0f1528]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dict.dashboard.tabs.overview}</span>
            </button>
          )}

          <button
            id="tab-people"
            type="button"
            role="tab"
            aria-selected={resolvedView === 'people'}
            onClick={() => setViewMode('people')}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
              resolvedView === 'people'
                ? 'bg-gradient-to-r from-[#4e37ec] to-[#6348f5] text-white shadow-[0_4px_12px_-3px_rgba(81,56,238,0.5)]'
                : 'text-slate-600 hover:bg-slate-50 hover:text-[#0f1528]'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dict.dashboard.tabs.people}</span>
          </button>

          {canViewFinancial ? (
            <button
              id="tab-financial"
              type="button"
              role="tab"
              aria-selected={resolvedView === 'financial'}
              onClick={() => setViewMode('financial')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                resolvedView === 'financial'
                  ? 'bg-gradient-to-r from-[#4e37ec] to-[#6348f5] text-white shadow-[0_4px_12px_-3px_rgba(81,56,238,0.5)]'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-[#0f1528]'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dict.dashboard.tabs.financial}</span>
            </button>
          ) : (
            <button
              id="tab-financial"
              type="button"
              role="tab"
              aria-selected={false}
              aria-disabled="true"
              disabled
              title={dict.common.superAdminOnly}
              className="inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[12.5px] font-medium text-slate-400"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dict.dashboard.tabs.financial}</span>
            </button>
          )}
        </div>

        <span className="font-mono text-[11px] font-medium text-slate-400">
          {analytics.range === 'yearly' && analytics.people.length > 0
            ? `${analytics.people[0]!.key} — ${analytics.people[analytics.people.length - 1]!.key}`
            : `${analytics.summary.rangeStartDate} — ${analytics.summary.rangeEndDate}`}
        </span>
      </div>

      {resolvedView === 'overview' && canViewFinancial ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <PeopleAnalyticsPanel
            analytics={analytics}
            chartType={peopleChartType}
            onChartTypeChange={setPeopleChartType}
            selectedMetrics={selectedPeopleMetrics}
            onSelectedMetricsChange={setSelectedPeopleMetrics}
            expanded={false}
            loading={loading}
          />
          <FinancialAnalyticsPanel
            analytics={analytics}
            chartType={financialChartType}
            onChartTypeChange={setFinancialChartType}
            filter={financialFilter}
            onFilterChange={setFinancialFilter}
            expanded={false}
            loading={loading}
          />
        </div>
      ) : resolvedView === 'financial' && canViewFinancial ? (
        <FinancialAnalyticsPanel
          analytics={analytics}
          chartType={financialChartType}
          onChartTypeChange={setFinancialChartType}
          filter={financialFilter}
          onFilterChange={setFinancialFilter}
          expanded
          loading={loading}
        />
      ) : (
        <PeopleAnalyticsPanel
          analytics={analytics}
          chartType={peopleChartType}
          onChartTypeChange={setPeopleChartType}
          selectedMetrics={selectedPeopleMetrics}
          onSelectedMetricsChange={setSelectedPeopleMetrics}
          expanded
          loading={loading}
        />
      )}
    </section>
  );
}
