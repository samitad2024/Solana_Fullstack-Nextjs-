import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { env } from '@/env';
import { createContainer } from '@/infrastructure/container';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

const resetSchema = z
  .object({
    confirmation: z.literal('RESET_DEV_DATABASE'),
  })
  .strict();

export async function POST(req: NextRequest) {
  if (env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability('SYSTEM_BACKUP');
    const body = await req.json();
    const parsed = resetSchema.parse(body);

    const container = createContainer();
    await container.resetDatabase.execute(session.user, parsed.confirmation);

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

