import { Suspense } from 'react';
import { Prisma } from '@/generated/prisma/client';
import { financialReportFiltersSchema } from '@/application/schemas';
import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { FinancialReportView } from '@/components/reports/financial-report-view';
import { FinancialReportSkeleton } from '@/components/ui/skeletons';
import type { FinancialReportScope } from '@/domain/ports';
import { createContainer } from '@/infrastructure/container';
import { prisma } from '@/infrastructure/prisma/client';
import { todayInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import { getSession } from '@/server/auth/get-session';

interface BreakdownRow {
  current: string;
  archived: string;
  cancelled: string;
  purged: string;
  grandTotal: string;
}

async function FinancialReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; scope?: string }>;
}) {
  const [session, sp] = await Promise.all([getSession(), searchParams]);
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="EXPORT_FINANCIAL_REPORT" />;
  }

  const parsed = financialReportFiltersSchema.safeParse({
    ...(sp.from ? { from: sp.from } : {}),
    ...(sp.to ? { to: sp.to } : {}),
    ...(sp.scope ? { scope: sp.scope } : {}),
  });

  const from = parsed.success ? (parsed.data.from ?? '') : '';
  const to = parsed.success ? (parsed.data.to ?? '') : '';
  const scope: FinancialReportScope = parsed.success ? (parsed.data.scope ?? 'all') : 'all';
  const filterError = parsed.success
    ? null
    : (parsed.error.issues[0]?.message ?? 'Invalid report filter.');

  const where: Prisma.PaymentWhereInput = {};
  if (from || to) {
    where.paymentDate = {
      ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
    };
  }
  if (scope === 'current') {
    where.student = { status: { in: ['ACTIVE', 'COC_READY'] } };
  } else if (scope === 'archived') {
    where.student = { status: 'ARCHIVED' };
  }

  const fromSql = from || null;
  const toSql = to || null;

  const container = createContainer();
  const [grouped, breakdownRows, payments] = await Promise.all([
    prisma.payment.groupBy({
      by: ['verificationStatus'],
      where,
      _sum: { paidAmount: true },
    }),
    prisma.$queryRaw<BreakdownRow[]>`
      SELECT
        COALESCE(SUM(p.paid_amount) FILTER (WHERE s.status IN ('ACTIVE', 'COC_READY')), 0)::text AS "current",
        COALESCE(SUM(p.paid_amount) FILTER (WHERE s.status = 'ARCHIVED'), 0)::text AS "archived",
        COALESCE(SUM(p.paid_amount) FILTER (WHERE s.status = 'CANCELLED'), 0)::text AS "cancelled",
        COALESCE(SUM(p.paid_amount) FILTER (WHERE p.student_id IS NULL), 0)::text AS "purged",
        COALESCE(SUM(p.paid_amount), 0)::text AS "grandTotal"
      FROM payments p
      LEFT JOIN students s ON s.id = p.student_id
      WHERE p.verification_status = 'VERIFIED'
        AND (${fromSql}::date IS NULL OR p.payment_date >= ${fromSql}::date)
        AND (${toSql}::date IS NULL OR p.payment_date <= ${toSql}::date)
    `,
    container.getPayments.getAllForReport(
      {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(scope !== 'all' ? { studentScope: scope } : {}),
      },
      session.user,
    ),
  ]);

  let verifiedTotal = Money.zero();
  let pendingTotal = Money.zero();
  let rejectedTotal = Money.zero();
  for (const g of grouped) {
    if (g.verificationStatus === 'VERIFIED') verifiedTotal = Money.fromPrisma(g._sum.paidAmount);
    if (g.verificationStatus === 'PENDING') pendingTotal = Money.fromPrisma(g._sum.paidAmount);
    if (g.verificationStatus === 'REJECTED') rejectedTotal = Money.fromPrisma(g._sum.paidAmount);
  }

  const rawBreakdown = breakdownRows[0];
  const verifiedBreakdown = {
    current: Money.fromPrisma(rawBreakdown?.current),
    archived: Money.fromPrisma(rawBreakdown?.archived),
    cancelled: Money.fromPrisma(rawBreakdown?.cancelled),
    purged: Money.fromPrisma(rawBreakdown?.purged),
    grandTotal: Money.fromPrisma(rawBreakdown?.grandTotal),
  };

  return (
    <FinancialReportView
      payments={payments}
      verifiedTotal={verifiedTotal}
      pendingTotal={pendingTotal}
      rejectedTotal={rejectedTotal}
      verifiedBreakdown={verifiedBreakdown}
      scope={scope}
      from={from}
      to={to}
      todayDate={todayInAddis()}
      generatedBy={session.user.fullName}
      filterError={filterError}
    />
  );
}

export default function FinancialReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; scope?: string }>;
}) {
  return (
    <Suspense fallback={<FinancialReportSkeleton />}>
      <FinancialReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
