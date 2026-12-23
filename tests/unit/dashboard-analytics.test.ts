import { describe, expect, it } from 'vitest';
import { analyticsRangeSchema } from '@/application/schemas';
import {
  buildAnalyticsBuckets,
  buildComparisonWindow,
} from '@/application/use-cases/reporting/analytics-buckets';
import {
  computeMetricTrend,
  formatTrendLabel,
} from '@/application/use-cases/reporting/analytics-trends';

describe('Dashboard Analytics Buckets & Schema', () => {
  it('validates allowed analytics date ranges and rejects invalid values', () => {
    expect(analyticsRangeSchema.parse('30d')).toBe('30d');
    expect(analyticsRangeSchema.parse('6m')).toBe('6m');
    expect(analyticsRangeSchema.parse('12m')).toBe('12m');
    expect(analyticsRangeSchema.parse('yearly')).toBe('yearly');
    expect(() => analyticsRangeSchema.parse('7d')).toThrow();
    expect(() => analyticsRangeSchema.parse('all')).toThrow();
  });

  it('builds 30 consecutive daily buckets in Africa/Addis_Ababa ending today', () => {
    // 2026-12-23T22:30:00Z is 2026-12-24T01:30:00+03:00 in Addis Ababa!
    const now = new Date('2026-12-23T22:30:00.000Z');
    const buckets = buildAnalyticsBuckets('30d', now);

    expect(buckets).toHaveLength(30);
    expect(buckets[0]).toMatchObject({
      key: '2026-11-25',
      label: 'Nov 25',
      fullLabel: 'Nov 25, 2026',
      startDate: '2026-11-25',
      endDate: '2026-11-25',
      bucketStart: '2026-11-25T00:00:00+03:00',
      bucketEnd: '2026-11-25T23:59:59.999+03:00',
    });
    expect(buckets[29]).toMatchObject({
      key: '2026-12-24',
      label: 'Dec 24',
      fullLabel: 'Dec 24, 2026',
      startDate: '2026-12-24',
      endDate: '2026-12-24',
    });
  });

  it('builds 6 and 12 monthly buckets crossing year boundaries cleanly (including leap Feb)', () => {
    const now = new Date('2024-02-15T10:00:00+03:00');
    const sixMonth = buildAnalyticsBuckets('6m', now);

    expect(sixMonth).toHaveLength(6);
    expect(sixMonth.map((b) => b.key)).toEqual([
      '2023-09',
      '2023-10',
      '2023-11',
      '2023-12',
      '2024-01',
      '2024-02',
    ]);
    expect(sixMonth[5]).toMatchObject({
      key: '2024-02',
      label: "Feb '24",
      fullLabel: 'February 2024',
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });

    const twelveMonth = buildAnalyticsBuckets('12m', now);
    expect(twelveMonth).toHaveLength(12);
    expect(twelveMonth[0]?.key).toBe('2023-03');
    expect(twelveMonth[11]?.key).toBe('2024-02');
  });

  it('builds yearly buckets spanning at least 5 years and honoring earlier DB history', () => {
    const now = new Date('2026-12-23T12:00:00+03:00');

    const defaultYears = buildAnalyticsBuckets('yearly', now);
    expect(defaultYears.map((b) => b.key)).toEqual(['2022', '2023', '2024', '2025', '2026']);

    const extendedYears = buildAnalyticsBuckets('yearly', now, 2020);
    expect(extendedYears.map((b) => b.key)).toEqual([
      '2020',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ]);
  });

  it('builds exact comparison windows across 30d, 6m, 12m, and yearly ranges', () => {
    const now = new Date('2026-12-24T01:00:00+03:00');

    const b30 = buildAnalyticsBuckets('30d', now);
    expect(buildComparisonWindow('30d', b30, now)).toEqual({
      baselineEnd: '2026-11-24T23:59:59.999+03:00',
      currentFlowStartDate: '2026-11-25',
      currentFlowEndDate: '2026-12-24',
      prevFlowStartDate: '2026-10-26',
      prevFlowEndDate: '2026-11-24',
      comparisonLabel: 'vs prior 30 days',
    });

    const b6 = buildAnalyticsBuckets('6m', now);
    expect(buildComparisonWindow('6m', b6, now)).toEqual({
      baselineEnd: '2026-06-30T23:59:59.999+03:00',
      currentFlowStartDate: '2026-07-01',
      currentFlowEndDate: '2026-12-31',
      prevFlowStartDate: '2026-01-01',
      prevFlowEndDate: '2026-06-30',
      comparisonLabel: 'vs prior 6 months',
    });

    const leapNow = new Date('2024-08-15T10:00:00+03:00');
    const b6Leap = buildAnalyticsBuckets('6m', leapNow);
    expect(buildComparisonWindow('6m', b6Leap, leapNow)).toMatchObject({
      baselineEnd: '2024-02-29T23:59:59.999+03:00',
      prevFlowStartDate: '2023-09-01',
      prevFlowEndDate: '2024-02-29',
    });

    const bYear = buildAnalyticsBuckets('yearly', now);
    expect(buildComparisonWindow('yearly', bYear, now)).toEqual({
      baselineEnd: '2025-12-31T23:59:59.999+03:00',
      currentFlowStartDate: '2026-01-01',
      currentFlowEndDate: '2026-12-31',
      prevFlowStartDate: '2025-01-01',
      prevFlowEndDate: '2025-12-31',
      comparisonLabel: 'vs 2025',
    });
  });

  it('computes honest zero-safe trends without dividing by zero', () => {
    const zeroFlat = computeMetricTrend(0, 0, 'vs prior 6 months');
    expect(zeroFlat).toMatchObject({ delta: 0, percentageChange: 0, direction: 'flat' });
    expect(formatTrendLabel(zeroFlat, 'count')).toBe('0%');

    const newGrowth = computeMetricTrend(8, 0, 'vs prior 6 months');
    expect(newGrowth).toMatchObject({ delta: 8, percentageChange: null, direction: 'up' });
    expect(formatTrendLabel(newGrowth, 'count')).toBe('+8 new');

    const newCurrency = computeMetricTrend(122000, 0, 'vs prior 6 months');
    expect(formatTrendLabel(newCurrency, 'currency')).toBe('+ETB 122K new');

    const upPct = computeMetricTrend(8, 7, 'vs prior 6 months');
    expect(upPct).toMatchObject({ delta: 1, percentageChange: 14, direction: 'up' });
    expect(formatTrendLabel(upPct, 'count')).toBe('+14%');

    const downPct = computeMetricTrend(1, 2, 'vs prior 6 months');
    expect(downPct).toMatchObject({ delta: -1, percentageChange: -50, direction: 'down' });
    expect(formatTrendLabel(downPct, 'count')).toBe('-50%');

    const tinyPct = computeMetricTrend(1005, 1000, 'vs prior 6 months');
    expect(tinyPct.percentageChange).toBe(0.5);
  });
});
