import { NextResponse, type NextRequest } from 'next/server';
import { ROLE_PERMISSIONS } from '@/domain/policies/AccessPolicy';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireUser } from '@/server/auth/require-user';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireUser({ allowMustChangePassword: true });
    return NextResponse.json(
      {
        user: session.user,
        capabilities: ROLE_PERMISSIONS[session.user.role],
      },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

