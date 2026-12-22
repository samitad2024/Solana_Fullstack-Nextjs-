import { NextResponse, type NextRequest } from 'next/server';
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
      'VERIFY_PAYMENT',
      'Access Denied: Only Super Admin can verify payments.',
    );
    await checkWriteRateLimit(session.user.id);

    const { id } = await context.params;
    const container = createContainer();
    const payment = await container.verifyPayment.execute(id, session.user, meta);

    return NextResponse.json(
      { payment },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

