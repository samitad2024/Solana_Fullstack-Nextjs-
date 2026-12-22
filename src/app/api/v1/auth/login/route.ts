import { NextResponse, type NextRequest } from 'next/server';
import { loginSchema } from '@/application/schemas';
import { loginWithPassword } from '@/application/use-cases/auth/AuthUseCases';
import { env } from '@/env';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON body.', code: 'VALIDATION_ERROR', requestId: meta.requestId },
        { status: 400, headers: { 'x-request-id': meta.requestId } },
      );
    }

    const parsed = loginSchema.parse(rawBody);
    const result = await loginWithPassword({
      username: parsed.username,
      password: parsed.password,
      meta,
    });

    const response = NextResponse.json(
      {
        user: result.user,
        capabilities: result.capabilities,
      },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );

    response.cookies.set(env.SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: env.SESSION_TTL_HOURS * 3600,
    });

    return response;
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

