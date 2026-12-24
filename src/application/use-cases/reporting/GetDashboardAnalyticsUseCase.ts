import 'server-only';
import type {
  AnalyticsRange,
  DashboardAnalytics,
  DashboardPeriodSummary,
  FinancialAnalyticsPoint,
  PeopleAnalyticsPoint,
} from '@/domain/entities';
import { prisma, type PrismaClientOrTx } from '@/infrastructure/prisma/client';
import { currentYearInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import {
  buildAnalyticsBuckets,
  buildComparisonWindow,
  type AnalyticsBucket,
  type AnalyticsComparisonWindow,
} from './analytics-buckets';
import { computeMetricTrend } from './analytics-trends';

interface PeopleRow {
  key: string;
  totalTrainees: number;
  activeRoster: number;
  cocReady: number;
  pendingApprovals: number;
}

interface FinancialRow {
  key: string;
  verifiedCollected: string;
  outstandingBalance: string;
}

interface FinancialSummaryRow {
  currentVerified: string;
  prevVerified: string;
  allTimeVerified: string;
  currentOutstanding: string;
  prevOutstanding: string;
}

interface PeopleLiveRow {
  totalTrainees: number;
  activeRoster: number;
  cocReady: number;
  pendingApprovals: number;
  pendingApprovalsAmount: string;
}

export interface GetDashboardAnalyticsOptions {
  includeFinancial?: boolean;
  now?: Date;
}

/**
 * Aggregates historical People and Financial analytics directly from PostgreSQL
 * across 30d (daily), 6m (monthly), 12m (monthly), or yearly time buckets,
 * including exact period-over-period KPI trend summaries.
 */
export class GetDashboardAnalyticsUseCase {
  constructor(private readonly db: PrismaClientOrTx = prisma) {}

  public async execute(
    range: AnalyticsRange,
    options: GetDashboardAnalyticsOptions = {},
  ): Promise<DashboardAnalytics> {
    const now = options.now ?? new Date();
    const includeFinancial = options.includeFinancial ?? false;

    const minYearInDb = range === 'yearly' ? await this.findEarliestDataYear(now) : undefined;
    const buckets = buildAnalyticsBuckets(range, now, minYearInDb);
    const comparison = buildComparisonWindow(range, buckets, now);
    const peopleBucketsWithBaseline = [
      ...buckets.map((b) => ({
        key: b.key,
        bucketStart: b.bucketStart,
        bucketEnd: b.bucketEnd,
        startDate: b.startDate,
        endDate: b.endDate,
      })),
      {
        key: '__baseline__',
        bucketStart: comparison.baselineEnd,
        bucketEnd: comparison.baselineEnd,
        startDate: comparison.prevFlowStartDate,
        endDate: comparison.prevFlowEndDate,
      },
    ];
    const bucketsJson = JSON.stringify(peopleBucketsWithBaseline.slice(0, buckets.length));
    const peopleWithBaselineJson = JSON.stringify(peopleBucketsWithBaseline);

    const [
      peopleWithBaselineRows,
      peopleLive,
      financialRows,
      financialSummaryRows,
    ] = await Promise.all([
      this.queryPeopleSeries(peopleWithBaselineJson),
      this.queryPeopleLiveSnapshot(includeFinancial),
      includeFinancial ? this.queryFinancialSeries(bucketsJson) : Promise.resolve(null),
      includeFinancial ? this.queryFinancialSummary(comparison) : Promise.resolve(null),
    ]);

    const peopleBaseline = peopleWithBaselineRows.find((r) => r.key === '__baseline__');
    const peopleRows = peopleWithBaselineRows.filter((r) => r.key !== '__baseline__');

    const people = this.mergePeopleRows(buckets, peopleRows);
    const financial = financialRows ? this.mergeFinancialRows(buckets, financialRows) : null;
    const summary = this.buildPeriodSummary({
      comparison,
      includeFinancial,
      peopleLive,
      peopleBaseline,
      financialSummary: financialSummaryRows?.[0],
    });

    return {
      range,
      people,
      financial,
      summary,
    };
  }

  private async findEarliestDataYear(now: Date): Promise<number> {
    const currentYear = currentYearInAddis(now);
    const rows = await this.db.$queryRaw<Array<{ minYear: number | null }>>`
      SELECT
        LEAST(
          COALESCE((SELECT MIN(EXTRACT(YEAR FROM registered_at AT TIME ZONE 'Africa/Addis_Ababa'))::int FROM students), ${currentYear}),
          COALESCE((SELECT MIN(EXTRACT(YEAR FROM payment_date))::int FROM payments), ${currentYear})
        ) AS "minYear"
    `;
    return rows[0]?.minYear ?? currentYear;
  }

  private async queryPeopleSeries(bucketsJson: string): Promise<PeopleRow[]> {
    return this.db.$queryRaw<PeopleRow[]>`
      WITH buckets AS (
        SELECT *
        FROM jsonb_to_recordset(${bucketsJson}::jsonb) AS b(
          "key" text,
          "bucketStart" timestamptz,
          "bucketEnd" timestamptz,
          "startDate" date,
          "endDate" date
        )
      ),
      student_stats AS (
        SELECT
          b."key",
          COUNT(s.id) FILTER (
            WHERE s.registered_at <= b."bucketEnd"
              AND s.status <> 'ARCHIVED'
          )::int AS "totalTrainees",
          COUNT(s.id) FILTER (
            WHERE s.registered_at <= b."bucketEnd"
              AND (
                s.status = 'ACTIVE'
                OR (s.status = 'COC_READY' AND COALESCE(s.coc_transition_at, s.updated_at) > b."bucketEnd")
                OR (
                  s.status = 'ARCHIVED'
                  AND COALESCE(s.archived_at, s.updated_at) > b."bucketEnd"
                  AND (s.coc_transition_at IS NULL OR s.coc_transition_at > b."bucketEnd")
                )
                OR (
                  s.status = 'CANCELLED'
                  AND s.updated_at > b."bucketEnd"
                  AND (s.coc_transition_at IS NULL OR s.coc_transition_at > b."bucketEnd")
                )
              )
          )::int AS "activeRoster",
          COUNT(s.id) FILTER (
            WHERE s.registered_at <= b."bucketEnd"
              AND (
                (s.status = 'COC_READY' AND COALESCE(s.coc_transition_at, s.updated_at) <= b."bucketEnd")
                OR (
                  s.status = 'ARCHIVED'
                  AND COALESCE(s.archived_at, s.updated_at) > b."bucketEnd"
                  AND s.coc_transition_at IS NOT NULL
                  AND s.coc_transition_at <= b."bucketEnd"
                )
                OR (
                  s.status = 'CANCELLED'
                  AND s.updated_at > b."bucketEnd"
                  AND s.coc_transition_at IS NOT NULL
                  AND s.coc_transition_at <= b."bucketEnd"
                )
              )
          )::int AS "cocReady"
        FROM buckets b
        LEFT JOIN students s ON s.registered_at <= b."bucketEnd"
        GROUP BY b."key"
      ),
      payment_stats AS (
        SELECT
          b."key",
          COUNT(p.id) FILTER (
            WHERE p.created_at <= b."bucketEnd"
              AND (
                p.verification_status = 'PENDING'
                OR (
                  p.verification_status IN ('VERIFIED', 'REJECTED')
                  AND COALESCE(p.verified_at, p.updated_at) > b."bucketEnd"
                )
              )
          )::int AS "pendingApprovals"
        FROM buckets b
        LEFT JOIN payments p ON p.created_at <= b."bucketEnd"
        GROUP BY b."key"
      )
      SELECT
        b."key",
        COALESCE(ss."totalTrainees", 0)::int AS "totalTrainees",
        COALESCE(ss."activeRoster", 0)::int AS "activeRoster",
        COALESCE(ss."cocReady", 0)::int AS "cocReady",
        COALESCE(ps."pendingApprovals", 0)::int AS "pendingApprovals"
      FROM buckets b
      LEFT JOIN student_stats ss ON ss."key" = b."key"
      LEFT JOIN payment_stats ps ON ps."key" = b."key"
      ORDER BY b."bucketStart" ASC
    `;
  }

  private async queryFinancialSeries(bucketsJson: string): Promise<FinancialRow[]> {
    return this.db.$queryRaw<FinancialRow[]>`
      WITH buckets AS (
        SELECT *
        FROM jsonb_to_recordset(${bucketsJson}::jsonb) AS b(
          "key" text,
          "bucketStart" timestamptz,
          "bucketEnd" timestamptz,
          "startDate" date,
          "endDate" date
        )
      ),
      verified_by_bucket AS (
        SELECT
          b."key",
          COALESCE(SUM(p.paid_amount), 0)::text AS "verifiedCollected"
        FROM buckets b
        LEFT JOIN payments p
          ON p.verification_status = 'VERIFIED'
         AND p.payment_date >= b."startDate"
         AND p.payment_date <= b."endDate"
         AND EXISTS (
           SELECT 1
           FROM students s
           WHERE s.id = p.student_id
             AND s.status IN ('ACTIVE', 'COC_READY')
         )
        GROUP BY b."key"
      ),
      student_verified_by_bucket AS (
        SELECT
          b."key",
          s.id AS student_id,
          s.total_fee,
          COALESCE(SUM(p.paid_amount), 0) AS verified_paid
        FROM buckets b
        JOIN students s
          ON s.registered_at <= b."bucketEnd"
         AND (
           s.status <> 'ARCHIVED'
           OR COALESCE(s.archived_at, s.updated_at) > b."bucketEnd"
         )
        LEFT JOIN payments p
          ON p.student_id = s.id
         AND p.verification_status = 'VERIFIED'
         AND COALESCE(p.verified_at, p.updated_at) <= b."bucketEnd"
        GROUP BY b."key", s.id, s.total_fee
      ),
      outstanding_by_bucket AS (
        SELECT
          "key",
          COALESCE(SUM(GREATEST(0, total_fee - verified_paid)), 0)::text AS "outstandingBalance"
        FROM student_verified_by_bucket
        GROUP BY "key"
      )
      SELECT
        b."key",
        COALESCE(vb."verifiedCollected", '0')::text AS "verifiedCollected",
        COALESCE(ob."outstandingBalance", '0')::text AS "outstandingBalance"
      FROM buckets b
      LEFT JOIN verified_by_bucket vb ON vb."key" = b."key"
      LEFT JOIN outstanding_by_bucket ob ON ob."key" = b."key"
      ORDER BY b."bucketStart" ASC
    `;
  }

  private async queryPeopleLiveSnapshot(includeFinancial: boolean): Promise<PeopleLiveRow> {
    const rows = await this.db.$queryRaw<PeopleLiveRow[]>`
      SELECT
        (SELECT COUNT(*)::int FROM students WHERE status <> 'ARCHIVED') AS "totalTrainees",
        (SELECT COUNT(*)::int FROM students WHERE status = 'ACTIVE') AS "activeRoster",
        (SELECT COUNT(*)::int FROM students WHERE status = 'COC_READY') AS "cocReady",
        (SELECT COUNT(*)::int FROM payments WHERE verification_status = 'PENDING') AS "pendingApprovals",
        CASE
          WHEN ${includeFinancial}::boolean
          THEN (SELECT COALESCE(SUM(paid_amount), 0)::text FROM payments WHERE verification_status = 'PENDING')
          ELSE '0.00'
        END AS "pendingApprovalsAmount"
    `;
    const row = rows[0];
    return {
      totalTrainees: Number(row?.totalTrainees ?? 0),
      activeRoster: Number(row?.activeRoster ?? 0),
      cocReady: Number(row?.cocReady ?? 0),
      pendingApprovals: Number(row?.pendingApprovals ?? 0),
      pendingApprovalsAmount: includeFinancial
        ? Money.fromPrisma(row?.pendingApprovalsAmount)
        : '0.00',
    };
  }

  private async queryFinancialSummary(
    comparison: AnalyticsComparisonWindow,
  ): Promise<FinancialSummaryRow[]> {
    return this.db.$queryRaw<FinancialSummaryRow[]>`
      WITH current_verified AS (
        SELECT COALESCE(SUM(p.paid_amount), 0)::text AS total
        FROM payments p
        JOIN students s ON s.id = p.student_id
        WHERE p.verification_status = 'VERIFIED'
          AND s.status IN ('ACTIVE', 'COC_READY')
          AND p.payment_date >= ${comparison.currentFlowStartDate}::date
          AND p.payment_date <= ${comparison.currentFlowEndDate}::date
      ),
      prev_verified AS (
        SELECT COALESCE(SUM(p.paid_amount), 0)::text AS total
        FROM payments p
        JOIN students s ON s.id = p.student_id
        WHERE p.verification_status = 'VERIFIED'
          AND s.status IN ('ACTIVE', 'COC_READY')
          AND p.payment_date >= ${comparison.prevFlowStartDate}::date
          AND p.payment_date <= ${comparison.prevFlowEndDate}::date
      ),
      all_time_verified AS (
        SELECT COALESCE(SUM(p.paid_amount), 0)::text AS total
        FROM payments p
        JOIN students s ON s.id = p.student_id
        WHERE p.verification_status = 'VERIFIED'
          AND s.status IN ('ACTIVE', 'COC_READY')
      ),
      current_outstanding AS (
        SELECT COALESCE(SUM(remaining_balance), 0)::text AS total
        FROM students
        WHERE status <> 'ARCHIVED'
      ),
      prev_student_verified AS (
        SELECT
          s.id AS student_id,
          s.total_fee,
          COALESCE(SUM(p.paid_amount), 0) AS verified_paid
        FROM students s
        LEFT JOIN payments p
          ON p.student_id = s.id
         AND p.verification_status = 'VERIFIED'
         AND COALESCE(p.verified_at, p.updated_at) <= ${comparison.baselineEnd}::timestamptz
        WHERE s.registered_at <= ${comparison.baselineEnd}::timestamptz
          AND (
            s.status <> 'ARCHIVED'
            OR COALESCE(s.archived_at, s.updated_at) > ${comparison.baselineEnd}::timestamptz
          )
        GROUP BY s.id, s.total_fee
      ),
      prev_outstanding AS (
        SELECT COALESCE(SUM(GREATEST(0, total_fee - verified_paid)), 0)::text AS total
        FROM prev_student_verified
      )
      SELECT
        (SELECT total FROM current_verified) AS "currentVerified",
        (SELECT total FROM prev_verified) AS "prevVerified",
        (SELECT total FROM all_time_verified) AS "allTimeVerified",
        (SELECT total FROM current_outstanding) AS "currentOutstanding",
        (SELECT total FROM prev_outstanding) AS "prevOutstanding"
    `;
  }

  private buildPeriodSummary(params: {
    comparison: AnalyticsComparisonWindow;
    includeFinancial: boolean;
    peopleLive: PeopleLiveRow;
    peopleBaseline: PeopleRow | undefined;
    financialSummary: FinancialSummaryRow | undefined;
  }): DashboardPeriodSummary {
    const { comparison, includeFinancial, peopleLive, peopleBaseline, financialSummary } = params;
    const label = comparison.comparisonLabel;

    const totalTrainees = computeMetricTrend(
      peopleLive.totalTrainees,
      Number(peopleBaseline?.totalTrainees ?? 0),
      label,
    );
    const activeRoster = computeMetricTrend(
      peopleLive.activeRoster,
      Number(peopleBaseline?.activeRoster ?? 0),
      label,
    );
    const cocReady = computeMetricTrend(
      peopleLive.cocReady,
      Number(peopleBaseline?.cocReady ?? 0),
      label,
    );
    const pendingApprovals = computeMetricTrend(
      peopleLive.pendingApprovals,
      Number(peopleBaseline?.pendingApprovals ?? 0),
      label,
    );

    if (!includeFinancial || !financialSummary) {
      return {
        comparisonLabel: label,
        rangeStartDate: comparison.currentFlowStartDate,
        rangeEndDate: comparison.currentFlowEndDate,
        totalTrainees,
        activeRoster,
        cocReady,
        pendingApprovals,
        pendingApprovalsAmount: null,
        verifiedCollected: null,
        allTimeVerifiedCollected: null,
        outstandingBalance: null,
      };
    }

    const currentVerified = Number(Money.fromPrisma(financialSummary.currentVerified));
    const prevVerified = Number(Money.fromPrisma(financialSummary.prevVerified));
    const allTimeVerifiedCollected = Number(Money.fromPrisma(financialSummary.allTimeVerified));
    const currentOutstanding = Number(Money.fromPrisma(financialSummary.currentOutstanding));
    const prevOutstanding = Number(Money.fromPrisma(financialSummary.prevOutstanding));

    return {
      comparisonLabel: label,
      rangeStartDate: comparison.currentFlowStartDate,
      rangeEndDate: comparison.currentFlowEndDate,
      totalTrainees,
      activeRoster,
      cocReady,
      pendingApprovals,
      pendingApprovalsAmount: Number(Money.fromPrisma(peopleLive.pendingApprovalsAmount)),
      verifiedCollected: computeMetricTrend(currentVerified, prevVerified, label),
      allTimeVerifiedCollected,
      outstandingBalance: computeMetricTrend(currentOutstanding, prevOutstanding, label),
    };
  }

  private mergePeopleRows(buckets: AnalyticsBucket[], rows: PeopleRow[]): PeopleAnalyticsPoint[] {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return buckets.map((b) => {
      const row = byKey.get(b.key);
      return {
        key: b.key,
        label: b.label,
        fullLabel: b.fullLabel,
        totalTrainees: Number(row?.totalTrainees ?? 0),
        activeRoster: Number(row?.activeRoster ?? 0),
        cocReady: Number(row?.cocReady ?? 0),
        pendingApprovals: Number(row?.pendingApprovals ?? 0),
      };
    });
  }

  private mergeFinancialRows(
    buckets: AnalyticsBucket[],
    rows: FinancialRow[],
  ): FinancialAnalyticsPoint[] {
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return buckets.map((b) => {
      const row = byKey.get(b.key);
      return {
        key: b.key,
        label: b.label,
        fullLabel: b.fullLabel,
        verifiedCollected: Number(Money.fromPrisma(row?.verifiedCollected ?? '0')),
        outstandingBalance: Number(Money.fromPrisma(row?.outstandingBalance ?? '0')),
      };
    });
  }
}
