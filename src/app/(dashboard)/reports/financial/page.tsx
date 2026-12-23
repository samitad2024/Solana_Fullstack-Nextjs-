import { Prisma } from '@/generated/prisma/client';
import { financialReportFiltersSchema } from '@/application/schemas';
import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { FinancialReportView } from '@/components/reports/financial-report-view';
import { createContainer } from '@/infrastructure/container';
import { prisma } from '@/infrastructure/prisma/client';
import { Money } from '@/lib/format/money';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function FinancialReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="EXPORT_FINANCIAL_REPORT" />;
  }

  const sp = await searchParams;
  const parsed = financialReportFiltersSchema.safeParse({
    ...(sp.from ? { from: sp.from } : {}),
    ...(sp.to ? { to: sp.to } : {}),
  });

  const from = parsed.success ? (parsed.data.from ?? '') : '';
  const to = parsed.success ? (parsed.data.to ?? '') : '';
  const filterError = parsed.success
    ? null
    : (parsed.error.issues[0]?.message ?? 'Invalid date range filter.');

  const where: Prisma.PaymentWhereInput = {};
  if (from || to) {
    where.paymentDate = {
      ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
    };
  }

  const container = createContainer();
  const [grouped, payments] = await Promise.all([
    prisma.payment.groupBy({
      by: ['verificationStatus'],
      where,
      _sum: { paidAmount: true },
    }),
    container.getPayments.getAllForReport(
      {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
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

  return (
    <FinancialReportView
      payments={payments}
      verifiedTotal={verifiedTotal}
      pendingTotal={pendingTotal}
      rejectedTotal={rejectedTotal}
      from={from}
      to={to}
      generatedBy={session.user.fullName}
      filterError={filterError}
    />
  );
}
