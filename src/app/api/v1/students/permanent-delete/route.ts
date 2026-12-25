import { NextResponse, type NextRequest } from 'next/server';
import { permanentDeleteStudentsSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';
import { verifySuperAdminReAuth } from '@/server/auth/verify-reauth';

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability(
      'DELETE_CLEARED_COC_STUDENT',
      'Access Denied: Only Super Admin can permanently delete trainee records.',
    );

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON body.', code: 'VALIDATION_ERROR', requestId: meta.requestId },
        { status: 400, headers: { 'x-request-id': meta.requestId } },
      );
    }

    const parsed = permanentDeleteStudentsSchema.parse(rawBody);
    const container = createContainer();

    await verifySuperAdminReAuth(
      container,
      session.user,
      parsed.password,
      meta,
      parsed.studentIds,
    );

    const result = await container.permanentDeleteStudents.execute(
      parsed.studentIds,
      parsed.confirmation,
      session.user,
      meta,
    );

    return NextResponse.json(result, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}
