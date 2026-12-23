import { subDays } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import type { AnalyticsRange } from '@/domain/entities';
import { TZ_NAME } from '@/lib/format/date';

export interface AnalyticsBucket {
  key: string;
  label: string;
  fullLabel: string;
  startDate: string;
  endDate: string;
  bucketStart: string;
  bucketEnd: string;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildDailyBuckets(todayStr: string, count: number): AnalyticsBucket[] {
  const todayNoonUtc = new Date(`${todayStr}T12:00:00Z`);
  const buckets: AnalyticsBucket[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = subDays(todayNoonUtc, offset);
    const key = d.toISOString().slice(0, 10);
    const year = key.slice(0, 4);
    const monthIdx = Number(key.slice(5, 7)) - 1;
    const dayNum = Number(key.slice(8, 10));
    const shortMonth = SHORT_MONTHS[monthIdx] ?? '';

    buckets.push({
      key,
      label: `${shortMonth} ${dayNum}`,
      fullLabel: `${shortMonth} ${dayNum}, ${year}`,
      startDate: key,
      endDate: key,
      bucketStart: `${key}T00:00:00+03:00`,
      bucketEnd: `${key}T23:59:59.999+03:00`,
    });
  }

  return buckets;
}

function buildMonthlyBuckets(
  currentYear: number,
  currentMonth: number,
  count: number,
): AnalyticsBucket[] {
  const buckets: AnalyticsBucket[] = [];
  const baseMonthIndex = currentYear * 12 + (currentMonth - 1);

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const totalMonths = baseMonthIndex - offset;
    const year = Math.floor(totalMonths / 12);
    const monthZeroBased = ((totalMonths % 12) + 12) % 12;
    const monthNum = monthZeroBased + 1;
    const mm = pad2(monthNum);
    const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
    const startDate = `${year}-${mm}-01`;
    const endDate = `${year}-${mm}-${pad2(lastDay)}`;
    const shortMonth = SHORT_MONTHS[monthZeroBased] ?? '';
    const fullMonth = FULL_MONTHS[monthZeroBased] ?? '';

    buckets.push({
      key: `${year}-${mm}`,
      label: `${shortMonth} '${String(year).slice(-2)}`,
      fullLabel: `${fullMonth} ${year}`,
      startDate,
      endDate,
      bucketStart: `${startDate}T00:00:00+03:00`,
      bucketEnd: `${endDate}T23:59:59.999+03:00`,
    });
  }

  return buckets;
}

function buildYearlyBuckets(currentYear: number, minYearInDb?: number): AnalyticsBucket[] {
  const boundedMin =
    minYearInDb !== undefined && Number.isFinite(minYearInDb)
      ? Math.max(currentYear - 15, Math.min(minYearInDb, currentYear))
      : currentYear;
  const startYear = Math.min(boundedMin, currentYear - 4);
  const buckets: AnalyticsBucket[] = [];

  for (let year = startYear; year <= currentYear; year += 1) {
    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;
    buckets.push({
      key: String(year),
      label: String(year),
      fullLabel: `Year ${year}`,
      startDate,
      endDate,
      bucketStart: `${startDate}T00:00:00+03:00`,
      bucketEnd: `${endDate}T23:59:59.999+03:00`,
    });
  }

  return buckets;
}

export interface AnalyticsComparisonWindow {
  baselineEnd: string;
  currentFlowStartDate: string;
  currentFlowEndDate: string;
  prevFlowStartDate: string;
  prevFlowEndDate: string;
  comparisonLabel: string;
}

function monthRangeBefore(year: number, month: number, monthCount: number): {
  startDate: string;
  endDate: string;
} {
  const firstIncludedMonthIndex = year * 12 + (month - 1);
  const prevEndIndex = firstIncludedMonthIndex - 1;
  const prevStartIndex = firstIncludedMonthIndex - monthCount;

  const startYear = Math.floor(prevStartIndex / 12);
  const startMonth = ((prevStartIndex % 12) + 12) % 12 + 1;

  const endYear = Math.floor(prevEndIndex / 12);
  const endMonth = ((prevEndIndex % 12) + 12) % 12 + 1;
  const endLastDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();

  return {
    startDate: `${startYear}-${pad2(startMonth)}-01`,
    endDate: `${endYear}-${pad2(endMonth)}-${pad2(endLastDay)}`,
  };
}

/**
 * Computes the matching comparison baseline (`Africa/Addis_Ababa`, UTC+3)
 * used to calculate period-over-period KPI trends without fabrication.
 */
export function buildComparisonWindow(
  range: AnalyticsRange,
  buckets: AnalyticsBucket[],
  now: Date = new Date(),
): AnalyticsComparisonWindow {
  const firstBucket = buckets[0];
  const lastBucket = buckets[buckets.length - 1];
  const todayStr = formatInTimeZone(now, TZ_NAME, 'yyyy-MM-dd');
  const currentYear = Number(todayStr.slice(0, 4));

  if (!firstBucket || !lastBucket) {
    return {
      baselineEnd: `${todayStr}T00:00:00+03:00`,
      currentFlowStartDate: todayStr,
      currentFlowEndDate: todayStr,
      prevFlowStartDate: todayStr,
      prevFlowEndDate: todayStr,
      comparisonLabel: 'vs prior period',
    };
  }

  if (range === '30d') {
    const firstNoonUtc = new Date(`${firstBucket.startDate}T12:00:00Z`);
    const prevEndDate = subDays(firstNoonUtc, 1).toISOString().slice(0, 10);
    const prevStartDate = subDays(firstNoonUtc, buckets.length).toISOString().slice(0, 10);
    return {
      baselineEnd: `${prevEndDate}T23:59:59.999+03:00`,
      currentFlowStartDate: firstBucket.startDate,
      currentFlowEndDate: lastBucket.endDate,
      prevFlowStartDate: prevStartDate,
      prevFlowEndDate: prevEndDate,
      comparisonLabel: 'vs prior 30 days',
    };
  }

  if (range === '6m' || range === '12m') {
    const startYear = Number(firstBucket.startDate.slice(0, 4));
    const startMonth = Number(firstBucket.startDate.slice(5, 7));
    const monthCount = range === '6m' ? 6 : 12;
    const prev = monthRangeBefore(startYear, startMonth, monthCount);
    return {
      baselineEnd: `${prev.endDate}T23:59:59.999+03:00`,
      currentFlowStartDate: firstBucket.startDate,
      currentFlowEndDate: lastBucket.endDate,
      prevFlowStartDate: prev.startDate,
      prevFlowEndDate: prev.endDate,
      comparisonLabel: range === '6m' ? 'vs prior 6 months' : 'vs prior 12 months',
    };
  }

  // Yearly: compare current calendar year against previous calendar year (YoY).
  const prevYear = currentYear - 1;
  return {
    baselineEnd: `${prevYear}-12-31T23:59:59.999+03:00`,
    currentFlowStartDate: `${currentYear}-01-01`,
    currentFlowEndDate: `${currentYear}-12-31`,
    prevFlowStartDate: `${prevYear}-01-01`,
    prevFlowEndDate: `${prevYear}-12-31`,
    comparisonLabel: `vs ${prevYear}`,
  };
}

/**
 * Generates ordered, timezone-consistent (`Africa/Addis_Ababa`, UTC+3) buckets
 * for dashboard time-series queries.
 */
export function buildAnalyticsBuckets(
  range: AnalyticsRange,
  now: Date = new Date(),
  minYearInDb?: number,
): AnalyticsBucket[] {
  const todayStr = formatInTimeZone(now, TZ_NAME, 'yyyy-MM-dd');
  const currentYear = Number(todayStr.slice(0, 4));
  const currentMonth = Number(todayStr.slice(5, 7));

  switch (range) {
    case '30d':
      return buildDailyBuckets(todayStr, 30);
    case '6m':
      return buildMonthlyBuckets(currentYear, currentMonth, 6);
    case '12m':
      return buildMonthlyBuckets(currentYear, currentMonth, 12);
    case 'yearly':
      return buildYearlyBuckets(currentYear, minYearInDb);
  }
}
