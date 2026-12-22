import { NextResponse, type NextRequest } from 'next/server';
import { purgeStudentsSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability(
      'DELETE_CLEARED_COC_STUDENT',
      'Access Denied: Only Super Admin can purge completed COC student records.',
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

    const parsed = purgeStudentsSchema.parse(rawBody);
    const container = createContainer();
    const count = await container.purgeCompletedCOCStudents.execute(
      parsed.studentIds,
      session.user,
      meta,
    );

    return NextResponse.json(
      { count },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

