import type { MetricTrend } from '@/domain/entities';
import { formatETB } from '@/lib/format/money';

function roundPercentage(pct: number): number {
  const abs = Math.abs(pct);
  if (abs > 0 && abs < 1) {
    return Math.round(pct * 10) / 10;
  }
  return Math.round(pct);
}

/**
 * Computes an exact, division-by-zero-safe period-over-period trend.
 * When `previous === 0` and `current !== 0`, `percentageChange` is `null`
 * so the UI can show an honest delta badge instead of a fabricated percentage.
 */
export function computeMetricTrend(
  current: number,
  previous: number,
  comparisonLabel: string,
): MetricTrend {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safePrevious = Number.isFinite(previous) ? previous : 0;
  const delta = Math.round((safeCurrent - safePrevious) * 100) / 100;

  const direction: MetricTrend['direction'] =
    delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';

  let percentageChange: number | null;
  if (safePrevious === 0) {
    percentageChange = safeCurrent === 0 ? 0 : null;
  } else {
    percentageChange = roundPercentage(((safeCurrent - safePrevious) / Math.abs(safePrevious)) * 100);
  }

  return {
    current: safeCurrent,
    previous: safePrevious,
    delta,
    percentageChange,
    direction,
    comparisonLabel,
  };
}

function formatCompactCurrencyDelta(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}ETB ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}ETB ${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return `${sign}ETB ${Math.round(abs).toLocaleString('en-US')}`;
}

/**
 * Formats a MetricTrend into a concise display label for KPI cards.
 */
export function formatTrendLabel(
  trend: MetricTrend,
  kind: 'count' | 'currency' = 'count',
): string {
  if (trend.percentageChange !== null) {
    const sign = trend.percentageChange > 0 ? '+' : '';
    return `${sign}${trend.percentageChange}%`;
  }

  if (kind === 'currency') {
    return `${formatCompactCurrencyDelta(trend.delta)} new`;
  }

  const sign = trend.delta > 0 ? '+' : '';
  return `${sign}${trend.delta.toLocaleString('en-US')} new`;
}

export function buildTrendTitle(
  trend: MetricTrend,
  kind: 'count' | 'currency' = 'count',
): string {
  const fmt = (n: number) =>
    kind === 'currency' ? formatETB(n) : n.toLocaleString('en-US');

  if (trend.previous === 0 && trend.current === 0) {
    return `No change (${fmt(0)} ${trend.comparisonLabel})`;
  }
  if (trend.previous === 0) {
    return `No prior baseline: ${fmt(0)} → ${fmt(trend.current)} (${trend.comparisonLabel})`;
  }
  return `${fmt(trend.previous)} → ${fmt(trend.current)} (${trend.comparisonLabel})`;
}
