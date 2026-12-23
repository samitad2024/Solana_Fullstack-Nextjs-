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
