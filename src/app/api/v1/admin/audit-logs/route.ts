import { NextResponse, type NextRequest } from 'next/server';
import { auditFiltersSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireCapability(
      'VIEW_AUDIT_LOGS',
      'Access Denied: Only Super Administrator is authorized to inspect system audit logs.',
    );

    const sp = req.nextUrl.searchParams;
    const parsed = auditFiltersSchema.parse({
      ...(sp.get('actionType') ? { actionType: sp.get('actionType')! } : {}),
      ...(sp.get('entityAffected') ? { entityAffected: sp.get('entityAffected')! } : {}),
      ...(sp.get('userId') ? { userId: sp.get('userId')! } : {}),
      ...(sp.get('from') ? { from: sp.get('from')! } : {}),
      ...(sp.get('to') ? { to: sp.get('to')! } : {}),
      ...(sp.get('page') ? { page: sp.get('page')! } : {}),
      ...(sp.get('pageSize') ? { pageSize: sp.get('pageSize')! } : {}),
    });

    const container = createContainer();
    const result = await container.getAuditLogs.execute(session.user, {
      ...(parsed.actionType ? { actionType: parsed.actionType } : {}),
      ...(parsed.entityAffected ? { entityAffected: parsed.entityAffected } : {}),
      ...(parsed.userId ? { userId: parsed.userId } : {}),
      ...(parsed.from ? { from: parsed.from } : {}),
      ...(parsed.to ? { to: parsed.to } : {}),
      page: parsed.page,
      pageSize: parsed.pageSize,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

