'use client';

import { useId } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, Minus, type LucideIcon } from 'lucide-react';
import type { MetricTrend } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { LinkPendingSpinner } from '@/components/ui/link-pending-indicator';
import { translateTrendLabel, translateTrendTitle } from '@/lib/i18n/helpers';

function buildSparklinePaths(values: number[], width: number, height: number): {
  linePath: string;
  areaPath: string;
} {
  if (values.length < 2) {
    return { linePath: '', areaPath: '' };
  }

  const padTop = 6;
  const padBottom = 4;
  const usableHeight = Math.max(1, height - padTop - padBottom);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal;

  const points = values.map((val, idx) => {
    const x = (idx / (values.length - 1)) * width;
    const normalized = span === 0 ? (maxVal === 0 ? 0.12 : 0.45) : (val - minVal) / span;
    const y = padTop + (1 - normalized) * usableHeight;
    return { x, y };
  });

  // Smooth monotone-safe horizontal tangent Bezier curve (avoids overshooting below baseline)
  let linePath = `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const midX = ((prev.x + curr.x) / 2).toFixed(2);
    linePath += ` C ${midX} ${prev.y.toFixed(2)}, ${midX} ${curr.y.toFixed(2)}, ${curr.x.toFixed(2)} ${curr.y.toFixed(2)}`;
  }

  const last = points[points.length - 1]!;
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${height} L ${points[0]!.x.toFixed(2)} ${height} Z`;

  return { linePath, areaPath };
}

function MiniSparkline({
  data,
  color,
  className,
}: {
  data: number[];
  color: string;
  className: string;
}) {
  const gradId = useId();
  const width = 120;
  const height = 44;
  const { linePath, areaPath } = buildSparklinePaths(data, width, height);

  if (!linePath) return null;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  accentClass?: string;
  iconContainerClass?: string;
  trend?: MetricTrend | null;
  trendKind?: 'count' | 'currency';
  /** When true, downward movement is treated as positive (e.g. Pending Approvals, Outstanding Balance). */
  invertTrendSentiment?: boolean;
  sparklineData?: number[];
  sparklineColor?: string;
  layout?: 'compact' | 'wide';
  href?: string;
  loading?: boolean;
}

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accentClass = 'text-[#5138ee]',
  iconContainerClass = 'bg-indigo-50 text-[#5138ee]',
  trend,
  trendKind = 'count',
  invertTrendSentiment = false,
  sparklineData,
  sparklineColor = '#5138ee',
  layout = 'compact',
  href,
  loading = false,
}: StatCardProps) {
  const { dict } = useI18n();
  const trendLabel = trend ? translateTrendLabel(dict, trend, trendKind) : null;
  const trendTitle = trend ? translateTrendTitle(dict, trend, trendKind) : undefined;

  let trendToneClass = 'text-slate-500';
  let TrendIcon = Minus;
  if (trend) {
    if (trend.direction === 'up') {
      TrendIcon = ArrowUpRight;
      trendToneClass = invertTrendSentiment ? 'text-amber-600' : 'text-emerald-600';
    } else if (trend.direction === 'down') {
      TrendIcon = ArrowDownRight;
      trendToneClass = invertTrendSentiment ? 'text-emerald-600' : 'text-rose-600';
    }
  }

  const cardInner =
    layout === 'wide' ? (
      <div
        className={`card-elevated machinery-border flex h-full items-center justify-between gap-4 px-5 py-4 transition ${
          href ? 'hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(15,23,42,0.12)]' : ''
        } ${loading ? 'opacity-65' : ''}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconContainerClass}`}
          >
            <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-slate-500">{label}</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="whitespace-nowrap font-mono text-xl font-bold tracking-tight text-[#0f1528] tabular-nums sm:text-[23px]">
                {value}
              </p>
              {trend && trendLabel && (
                <span
                  title={trendTitle}
                  className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-semibold tabular-nums ${trendToneClass}`}
                >
                  <TrendIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{trendLabel}</span>
                </span>
              )}
            </div>
            {subtext && (
              <p className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-400">
                {subtext}
              </p>
            )}
          </div>
        </div>

        {sparklineData && sparklineData.length >= 2 && (
          <div className="hidden shrink-0 sm:block">
            <MiniSparkline
              data={sparklineData}
              color={sparklineColor}
              className="h-12 w-24 md:w-32 lg:w-36"
            />
          </div>
        )}
      </div>
    ) : (
      <div
        className={`card-elevated machinery-border flex h-full flex-col justify-between px-5 py-4 transition ${
          href ? 'hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-10px_rgba(15,23,42,0.12)]' : ''
        } ${loading ? 'opacity-65' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconContainerClass}`}
            >
              <Icon className={`h-[19px] w-[19px] ${accentClass}`} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-slate-500">{label}</p>
              <p className="mt-0.5 font-mono text-2xl font-bold leading-tight tracking-tight text-[#0f1528] tabular-nums">
                {value}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-end justify-between gap-2">
          <div className="min-w-0">
            {trend && trendLabel && (
              <span
                title={trendTitle}
                className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-semibold tabular-nums ${trendToneClass}`}
              >
                <TrendIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{trendLabel}</span>
              </span>
            )}
            {subtext && (
              <p className="mt-0.5 truncate font-mono text-[11px] font-medium text-slate-400">
                {subtext}
              </p>
            )}
          </div>

          {sparklineData && sparklineData.length >= 2 && (
            <MiniSparkline
              data={sparklineData}
              color={sparklineColor}
              className="h-10 w-24 shrink-0"
            />
          )}
        </div>
      </div>
    );

  if (href) {
    return (
      <Link
        href={href}
        className="relative block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5138ee] focus-visible:ring-offset-2"
      >
        {cardInner}
        <span className="pointer-events-none absolute right-3.5 top-3.5">
          <LinkPendingSpinner className="h-3.5 w-3.5 text-[#5138ee]" />
        </span>
      </Link>
    );
  }

  return cardInner;
}
