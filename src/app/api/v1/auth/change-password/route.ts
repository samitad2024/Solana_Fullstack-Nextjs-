import { NextResponse, type NextRequest } from 'next/server';
import { changePasswordSchema } from '@/application/schemas';
import { changeOwnPassword } from '@/application/use-cases/auth/AuthUseCases';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireUser } from '@/server/auth/require-user';

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireUser({ allowMustChangePassword: true });

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON body.', code: 'VALIDATION_ERROR', requestId: meta.requestId },
        { status: 400, headers: { 'x-request-id': meta.requestId } },
      );
    }

    const parsed = changePasswordSchema.parse(rawBody);
    await changeOwnPassword({
      user: session.user,
      currentSessionId: session.sessionId,
      currentPassword: parsed.currentPassword,
      newPassword: parsed.newPassword,
      meta,
    });

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

