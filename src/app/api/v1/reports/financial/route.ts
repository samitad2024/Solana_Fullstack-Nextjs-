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

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireCapability('EXPORT_FINANCIAL_REPORT');
    await checkExportRateLimit(session.user.id);

    const sp = req.nextUrl.searchParams;
    const parsed = financialReportFiltersSchema.parse({
      ...(sp.get('from') ? { from: sp.get('from')! } : {}),
      ...(sp.get('to') ? { to: sp.get('to')! } : {}),
    });
    const from = parsed.from ?? null;
    const to = parsed.to ?? null;

    const where: Prisma.PaymentWhereInput = {};
    if (from || to) {
      where.paymentDate = {
        ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T23:59:59Z`) } : {}),
      };
    }

    const [byStatusRaw, byMethodRaw] = await Promise.all([
      prisma.payment.groupBy({
        by: ['verificationStatus'],
        where,
        _count: { _all: true },
        _sum: { paidAmount: true },
      }),
      prisma.payment.groupBy({
        by: ['paymentMethod'],
        where: { ...where, verificationStatus: 'VERIFIED' },
        _count: { _all: true },
        _sum: { paidAmount: true },
      }),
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

    const container = createContainer();
    await container.auditLogRepo.append({
      userId: session.user.id,
      actorName: session.user.fullName,
      actionType: 'EXPORT_FINANCIAL_REPORT',
      entityAffected: 'REPORTS',
      entityId: 'FINANCIAL',
      payload: { from, to },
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
        byStatus,
        byMethod,
      },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

