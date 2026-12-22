import { NextResponse, type NextRequest } from 'next/server';
import { createSubAdminSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    await requireCapability('MANAGE_SUB_ADMINS');
    const container = createContainer();
    const subAdmins = await container.getUsers.getSubAdmins();
    return NextResponse.json(
      { data: subAdmins },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

export async function POST(req: NextRequest) {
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

    const parsed = createSubAdminSchema.parse(rawBody);
    const container = createContainer();
    const result = await container.manageSubAdmin.create(parsed, session.user, meta);

    return NextResponse.json(result, {
      status: 201,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

