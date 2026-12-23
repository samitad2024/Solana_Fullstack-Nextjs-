// Domain Entity: Operations Dashboard Analytics
// Pure domain model — zero framework or infrastructure dependencies.

export type AnalyticsRange = '30d' | '6m' | '12m' | 'yearly';

export type PeopleMetricKey =
  | 'totalTrainees'
  | 'activeRoster'
  | 'cocReady'
  | 'pendingApprovals';

export type FinancialMetricKey = 'verifiedCollected' | 'outstandingBalance';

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
}
