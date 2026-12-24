import { NextResponse, type NextRequest } from 'next/server';
import { Prisma } from '@/generated/prisma/client';
import { financialReportFiltersSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { prisma } from '@/infrastructure/prisma/client';
import { checkExportRateLimit } from '@/infrastructure/security/rate-limit';
import { Money } from '@/lib/format/money';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

interface BreakdownRow {
  current: string;
  archived: string;
  cancelled: string;
  purged: string;
  grandTotal: string;
}

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireCapability('EXPORT_FINANCIAL_REPORT');
    await checkExportRateLimit(session.user.id);

    const sp = req.nextUrl.searchParams;
    const parsed = financialReportFiltersSchema.parse({
      ...(sp.get('from') ? { from: sp.get('from')! } : {}),
      ...(sp.get('to') ? { to: sp.get('to')! } : {}),
      ...(sp.get('scope') ? { scope: sp.get('scope')! } : {}),
    });
    const from = parsed.from ?? null;
    const to = parsed.to ?? null;
    const scope = parsed.scope ?? 'all';

    const dateWhere: Prisma.PaymentWhereInput = {};
    if (from || to) {
      dateWhere.paymentDate = {
        ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
      };
    }

    const scopeWhere: Prisma.PaymentWhereInput = { ...dateWhere };
    if (scope === 'current') {
      scopeWhere.student = { status: { in: ['ACTIVE', 'COC_READY'] } };
    } else if (scope === 'archived') {
      scopeWhere.student = { status: 'ARCHIVED' };
    }

    const [byStatusRaw, byMethodRaw, breakdownRows] = await Promise.all([
      prisma.payment.groupBy({
        by: ['verificationStatus'],
        where: scopeWhere,
        _count: { _all: true },
        _sum: { paidAmount: true },
      }),
      prisma.payment.groupBy({
        by: ['paymentMethod'],
        where: { ...scopeWhere, verificationStatus: 'VERIFIED' },
        _count: { _all: true },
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
          AND (${from}::date IS NULL OR p.payment_date >= ${from}::date)
          AND (${to}::date IS NULL OR p.payment_date <= ${to}::date)
      `,
    ]);

    const byStatus = {
      VERIFIED: { count: 0, amount: Money.zero() },
      PENDING: { count: 0, amount: Money.zero() },
      REJECTED: { count: 0, amount: Money.zero() },
    };
    for (const row of byStatusRaw) {
      byStatus[row.verificationStatus] = {
        count: row._count._all,
        amount: Money.fromPrisma(row._sum.paidAmount),
      };
    }

    const byMethod: Record<string, { count: number; amount: string }> = {};
    for (const row of byMethodRaw) {
      byMethod[row.paymentMethod] = {
        count: row._count._all,
        amount: Money.fromPrisma(row._sum.paidAmount),
      };
    }

    const rawBreakdown = breakdownRows[0];
    const verifiedBreakdown = {
      current: Money.fromPrisma(rawBreakdown?.current),
      archived: Money.fromPrisma(rawBreakdown?.archived),
      cancelled: Money.fromPrisma(rawBreakdown?.cancelled),
      purged: Money.fromPrisma(rawBreakdown?.purged),
      grandTotal: Money.fromPrisma(rawBreakdown?.grandTotal),
    };

    const container = createContainer();
    await container.auditLogRepo.append({
      userId: session.user.id,
      actorName: session.user.fullName,
      actionType: 'EXPORT_FINANCIAL_REPORT',
      entityAffected: 'REPORTS',
      entityId: 'FINANCIAL',
      payload: { from, to, scope },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId,
    });

    return NextResponse.json(
      {
        organization: 'Solana Machinery Rentals and License Center',
        generatedAt: new Date().toISOString(),
        generatedBy: session.user.fullName,
        period: { from, to },
        scope,
        byStatus,
        byMethod,
        verifiedBreakdown,
      },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

