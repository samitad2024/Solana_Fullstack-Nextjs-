import { NextResponse, type NextRequest } from 'next/server';
import { updateStudentDetailsSchema } from '@/application/schemas';
import { NotFoundError } from '@/domain/errors/DomainError';
import { createContainer } from '@/infrastructure/container';
import { checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';
import { requireUser } from '@/server/auth/require-user';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    await requireUser();
    const { id } = await context.params;
    const container = createContainer();
    const student = await container.getStudents.getById(id);
    if (!student) {
      throw new NotFoundError(`Student ${id} not found.`);
    }
    return NextResponse.json(
      { student },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    assertSameOrigin(req);
    const session = await requireCapability('EDIT_STUDENT_INFO');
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

    const parsed = updateStudentDetailsSchema.parse(rawBody);
    const { id } = await context.params;
    const container = createContainer();
    const student = await container.updateStudentDetails.execute(
      id,
      {
        ...(parsed.firstName !== undefined ? { firstName: parsed.firstName } : {}),
        ...(parsed.middleName !== undefined ? { middleName: parsed.middleName } : {}),
        ...(parsed.lastName !== undefined ? { lastName: parsed.lastName } : {}),
        ...(parsed.gender !== undefined ? { gender: parsed.gender } : {}),
        ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
        ...(parsed.alternativePhone !== undefined
          ? { alternativePhone: parsed.alternativePhone }
          : {}),
        ...(parsed.emergencyContact !== undefined
          ? { emergencyContact: parsed.emergencyContact }
          : {}),
        ...(parsed.emergencyPhone !== undefined ? { emergencyPhone: parsed.emergencyPhone } : {}),
        ...(parsed.program !== undefined ? { program: parsed.program } : {}),
        ...(parsed.machineryCategory !== undefined
          ? { machineryCategory: parsed.machineryCategory }
          : {}),
        ...(parsed.licenseType !== undefined ? { licenseType: parsed.licenseType } : {}),
      },
      session.user,
      meta,
    );

    return NextResponse.json(
      { student },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

