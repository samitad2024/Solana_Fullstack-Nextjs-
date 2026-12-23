// Domain Entity: Operations Dashboard Analytics
// Pure domain model — zero framework or infrastructure dependencies.

export type AnalyticsRange = '30d' | '6m' | '12m' | 'yearly';

export type PeopleMetricKey = 'totalTrainees' | 'activeRoster' | 'cocReady' | 'pendingApprovals';

export type FinancialMetricKey = 'verifiedCollected' | 'outstandingBalance';

export type TrendDirection = 'up' | 'down' | 'flat';

export interface MetricTrend {
  current: number;
  previous: number;
  delta: number;
  /** Null when previous baseline is 0 and current is non-zero (avoids division by zero). */
  percentageChange: number | null;
  direction: TrendDirection;
  comparisonLabel: string;
}

export interface DashboardPeriodSummary {
  comparisonLabel: string;
  rangeStartDate: string;
  rangeEndDate: string;
  totalTrainees: MetricTrend;
  activeRoster: MetricTrend;
  cocReady: MetricTrend;
  pendingApprovals: MetricTrend;
  pendingApprovalsAmount: number | null;
  verifiedCollected: MetricTrend | null;
  allTimeVerifiedCollected: number | null;
  outstandingBalance: MetricTrend | null;
}

export interface PeopleAnalyticsPoint {
  key: string;
  label: string;
  fullLabel: string;
  totalTrainees: number;
  activeRoster: number;
  cocReady: number;
  pendingApprovals: number;
}

export interface FinancialAnalyticsPoint {
  key: string;
  label: string;
  fullLabel: string;
  verifiedCollected: number;
  outstandingBalance: number;
}

export interface DashboardAnalytics {
  range: AnalyticsRange;
  people: PeopleAnalyticsPoint[];
  financial: FinancialAnalyticsPoint[] | null;
  summary: DashboardPeriodSummary;
}
