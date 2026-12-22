import { NextResponse, type NextRequest } from 'next/server';
import { updateStudentStatusSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability(
      'MOVE_STUDENT_TO_COC',
      'Access Denied: Only Super Admin can change student lifecycle status.',
    );
    await checkWriteRateLimit(session.user.id);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON body.', code: 'VALIDATION_ERROR', requestId: meta.requestId },
        { status: 400, headers: { 'x-request-id': meta.requestId } },
      );
    }

    const parsed = updateStudentStatusSchema.parse(rawBody);
    const { id } = await context.params;
    const container = createContainer();
    const student = await container.updateStudentStatus.execute(
      id,
      parsed.status,
      session.user,
      {
        ...(parsed.acknowledgeOutstandingBalance !== undefined
          ? { acknowledgeOutstandingBalance: parsed.acknowledgeOutstandingBalance }
          : {}),
      },
      meta,
    );

    return NextResponse.json(
      { student },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

