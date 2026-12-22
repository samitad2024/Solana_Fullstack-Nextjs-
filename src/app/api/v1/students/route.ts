import { NextResponse, type NextRequest } from 'next/server';
import { registerStudentSchema, studentFiltersSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';
import { requireUser } from '@/server/auth/require-user';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    await requireUser();
    const sp = req.nextUrl.searchParams;
    const parsed = studentFiltersSchema.parse({
      ...(sp.get('q') ? { q: sp.get('q')! } : {}),
      ...(sp.get('status') ? { status: sp.get('status')! } : {}),
      ...(sp.get('category') ? { category: sp.get('category')! } : {}),
      ...(sp.get('verificationStatus') ? { verificationStatus: sp.get('verificationStatus')! } : {}),
      ...(sp.get('financialStatus') ? { financialStatus: sp.get('financialStatus')! } : {}),
      ...(sp.get('sort') ? { sort: sp.get('sort')! } : {}),
      ...(sp.get('page') ? { page: sp.get('page')! } : {}),
      ...(sp.get('pageSize') ? { pageSize: sp.get('pageSize')! } : {}),
    });

    const container = createContainer();
    const result = await container.getStudents.execute({
      ...(parsed.q ? { search: parsed.q } : {}),
      ...(parsed.status ? { status: parsed.status } : {}),
      ...(parsed.category ? { category: parsed.category } : {}),
      ...(parsed.verificationStatus ? { verificationStatus: parsed.verificationStatus } : {}),
      ...(parsed.financialStatus ? { financialStatus: parsed.financialStatus } : {}),
      ...(parsed.sort ? { sort: parsed.sort } : {}),
      page: parsed.page,
      pageSize: parsed.pageSize,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

export async function POST(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability('REGISTER_STUDENT');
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

    const parsed = registerStudentSchema.parse(rawBody);
    const container = createContainer();
    const result = await container.registerStudent.execute(parsed, session.user, meta);

    return NextResponse.json(result, {
      status: 201,
      headers: { 'x-request-id': meta.requestId },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

