import { NextResponse, type NextRequest } from 'next/server';
import { rejectPaymentSchema } from '@/application/schemas';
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
      'REJECT_PAYMENT',
      'Access Denied: Only Super Admin can reject payments.',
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

    const parsed = rejectPaymentSchema.parse(rawBody);
    const { id } = await context.params;
    const container = createContainer();
    const payment = await container.rejectPayment.execute(id, parsed.reason, session.user, meta);

    return NextResponse.json(
      { payment },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

