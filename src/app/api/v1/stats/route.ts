import { NextResponse, type NextRequest } from 'next/server';
import { createContainer } from '@/infrastructure/container';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireUser } from '@/server/auth/require-user';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireUser();
    const container = createContainer();
    const stats = await container.getSystemStats.execute();

    if (session.user.role === 'SUB_ADMIN') {
      return NextResponse.json(
        {
          totalStudents: stats.totalStudents,
          activeStudents: stats.activeStudents,
          cocReadyStudents: stats.cocReadyStudents,
          pendingApprovalsCount: stats.pendingApprovalsCount,
        },
        { status: 200, headers: { 'x-request-id': meta.requestId } },
      );
    }

    return NextResponse.json(stats, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

