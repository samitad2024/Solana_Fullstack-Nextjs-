import 'server-only';
import type {
  AnalyticsRange,
  DashboardAnalytics,
  FinancialAnalyticsPoint,
  PeopleAnalyticsPoint,
} from '@/domain/entities';
import { prisma, type PrismaClientOrTx } from '@/infrastructure/prisma/client';
import { currentYearInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import { buildAnalyticsBuckets, type AnalyticsBucket } from './analytics-buckets';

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

export interface GetDashboardAnalyticsOptions {
  includeFinancial?: boolean;
  now?: Date;
}

/**
 * Aggregates historical People and Financial analytics directly from PostgreSQL
 * across 30d (daily), 6m (monthly), 12m (monthly), or yearly time buckets.
 */
export class GetDashboardAnalyticsUseCase {
  constructor(private readonly db: PrismaClientOrTx = prisma) {}

  public async execute(
    range: AnalyticsRange,
    options: GetDashboardAnalyticsOptions = {},
  ): Promise<DashboardAnalytics> {
    const now = options.now ?? new Date();
    const includeFinancial = options.includeFinancial ?? false;

    const minYearInDb =
      range === 'yearly' ? await this.findEarliestDataYear(now) : undefined;
    const buckets = buildAnalyticsBuckets(range, now, minYearInDb);
    const bucketsJson = JSON.stringify(
      buckets.map((b) => ({
        key: b.key,
        bucketStart: b.bucketStart,
        bucketEnd: b.bucketEnd,
        startDate: b.startDate,
        endDate: b.endDate,
      })),
    );

    const [peopleRows, financialRows] = await Promise.all([
      this.queryPeopleSeries(bucketsJson),
      includeFinancial ? this.queryFinancialSeries(bucketsJson) : Promise.resolve(null),
    ]);

    const people = this.mergePeopleRows(buckets, peopleRows);
    const financial = financialRows ? this.mergeFinancialRows(buckets, financialRows) : null;

    return {
      range,
      people,
      financial,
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
          COUNT(s.id) FILTER (WHERE s.registered_at <= b."bucketEnd")::int AS "totalTrainees",
          COUNT(s.id) FILTER (
            WHERE s.registered_at <= b."bucketEnd"
              AND (
                s.status = 'ACTIVE'
                OR (s.status = 'COC_READY' AND COALESCE(s.coc_transition_at, s.updated_at) > b."bucketEnd")
                OR (
                  s.status IN ('CANCELLED', 'ARCHIVED')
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
                  s.status IN ('CANCELLED', 'ARCHIVED')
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
        GROUP BY b."key"
      ),
      student_verified_by_bucket AS (
        SELECT
          b."key",
          s.id AS student_id,
          s.total_fee,
          COALESCE(SUM(p.paid_amount), 0) AS verified_paid
        FROM buckets b
        JOIN students s ON s.registered_at <= b."bucketEnd"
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

  private mergePeopleRows(
    buckets: AnalyticsBucket[],
    rows: PeopleRow[],
  ): PeopleAnalyticsPoint[] {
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
