import { NextResponse, type NextRequest } from 'next/server';
import { analyticsRangeSchema } from '@/application/schemas';
import { hasPermission } from '@/domain/policies/AccessPolicy';
import { createContainer } from '@/infrastructure/container';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireUser } from '@/server/auth/require-user';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireUser();
    const rawRange = req.nextUrl.searchParams.get('range') ?? '12m';
    const range = analyticsRangeSchema.parse(rawRange);

    const includeFinancial = hasPermission(session.user.role, 'VIEW_FINANCIAL_SUMMARY');
    const container = createContainer();
    const analytics = await container.getDashboardAnalytics.execute(range, {
      includeFinancial,
    });

    return NextResponse.json(analytics, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}
