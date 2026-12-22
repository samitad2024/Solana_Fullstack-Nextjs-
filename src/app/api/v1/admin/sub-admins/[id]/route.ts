import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

const patchSubAdminSchema = z
  .object({
    action: z.enum(['deactivate', 'reactivate', 'reset_password']),
  })
  .strict();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability('MANAGE_SUB_ADMINS');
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

    const parsed = patchSubAdminSchema.parse(rawBody);
    const { id } = await context.params;
    const container = createContainer();

    if (parsed.action === 'deactivate') {
      const user = await container.manageSubAdmin.deactivate(id, session.user, meta);
      return NextResponse.json(
        { user },
        { status: 200, headers: { 'x-request-id': meta.requestId } },
      );
    }
    if (parsed.action === 'reactivate') {
      const user = await container.manageSubAdmin.reactivate(id, session.user, meta);
      return NextResponse.json(
        { user },
        { status: 200, headers: { 'x-request-id': meta.requestId } },
      );
    }

    const result = await container.manageSubAdmin.resetPassword(id, session.user, meta);
    return NextResponse.json(result, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    await checkWriteRateLimit(session.user.id);

    const { id } = await context.params;
    const container = createContainer();
    const result = await container.manageSubAdmin.remove(id, session.user, meta);

    return NextResponse.json(result, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

