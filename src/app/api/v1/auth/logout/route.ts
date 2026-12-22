import { NextResponse, type NextRequest } from 'next/server';
import { logoutSession } from '@/application/use-cases/auth/AuthUseCases';
import { env } from '@/env';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireUser } from '@/server/auth/require-user';

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireUser({ allowMustChangePassword: true });
    await logoutSession({ sessionId: session.sessionId, user: session.user, meta });

    const response = NextResponse.json(
      { ok: true },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
    response.cookies.set(env.SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return response;
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

