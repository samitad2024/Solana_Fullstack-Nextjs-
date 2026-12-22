import { NextResponse, type NextRequest } from 'next/server';
import { paymentFiltersSchema, recordPaymentSchema } from '@/application/schemas';
import { ConflictError, ValidationError } from '@/domain/errors/DomainError';
import { createContainer } from '@/infrastructure/container';
import { checkUploadRateLimit, checkWriteRateLimit } from '@/infrastructure/security/rate-limit';
import { attachProofToPayment } from '@/infrastructure/storage/proof-service';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { assertSameOrigin, getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';
import { requireUser } from '@/server/auth/require-user';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireUser();
    const sp = req.nextUrl.searchParams;
    const parsed = paymentFiltersSchema.parse({
      ...(sp.get('verificationStatus') ? { verificationStatus: sp.get('verificationStatus')! } : {}),
      ...(sp.get('method') ? { method: sp.get('method')! } : {}),
      ...(sp.get('category') ? { category: sp.get('category')! } : {}),
      ...(sp.get('studentId') ? { studentId: sp.get('studentId')! } : {}),
      ...(sp.get('from') ? { from: sp.get('from')! } : {}),
      ...(sp.get('to') ? { to: sp.get('to')! } : {}),
      ...(sp.get('page') ? { page: sp.get('page')! } : {}),
      ...(sp.get('pageSize') ? { pageSize: sp.get('pageSize')! } : {}),
    });

    const container = createContainer();
    const result = await container.getPayments.execute(
      {
        ...(parsed.verificationStatus ? { verificationStatus: parsed.verificationStatus } : {}),
        ...(parsed.method ? { method: parsed.method } : {}),
        ...(parsed.category ? { category: parsed.category } : {}),
        ...(parsed.studentId ? { studentId: parsed.studentId } : {}),
        ...(parsed.from ? { from: parsed.from } : {}),
        ...(parsed.to ? { to: parsed.to } : {}),
        page: parsed.page,
        pageSize: parsed.pageSize,
      },
      session.user,
    );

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
    const session = await requireCapability('RECORD_PAYMENT_PENDING');
    await checkWriteRateLimit(session.user.id);

    const contentType = req.headers.get('content-type') ?? '';
    let rawBody: Record<string, unknown>;
    let proofFile: File | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      rawBody = {
        studentId: formData.get('studentId'),
        paymentCategory: formData.get('paymentCategory'),
        paidAmount: formData.get('paidAmount'),
        payerName: formData.get('payerName'),
        paidAccount: formData.get('paidAccount'),
        paymentMethod: formData.get('paymentMethod'),
        transactionNumber: formData.get('transactionNumber'),
        ...(formData.get('paymentDate') ? { paymentDate: formData.get('paymentDate') } : {}),
      };
      const fileEntry = formData.get('proof') ?? formData.get('file');
      if (fileEntry instanceof File && fileEntry.size > 0) {
        proofFile = fileEntry;
      }
    } else {
      try {
        rawBody = (await req.json()) as Record<string, unknown>;
      } catch {
        return NextResponse.json(
          { error: 'Malformed JSON body.', code: 'VALIDATION_ERROR', requestId: meta.requestId },
          { status: 400, headers: { 'x-request-id': meta.requestId } },
        );
      }
    }

    const parsed = recordPaymentSchema.parse(rawBody);
    const container = createContainer();
    const payment = await container.recordPayment.execute(parsed, session.user, meta);

    let proofWarning: string | undefined;
    if (proofFile) {
      await checkUploadRateLimit(session.user.id);
      const rawBuffer = Buffer.from(await proofFile.arrayBuffer());
      try {
        const proof = await attachProofToPayment({
          paymentUuid: payment.id,
          fileName: proofFile.name,
          rawBuffer,
          actor: session.user,
          meta,
        });
        payment.proofs = [proof];
      } catch (err) {
        if (err instanceof ValidationError || err instanceof ConflictError) {
          throw err;
        }
        proofWarning = 'Payment recorded, but the proof could not be attached. Please retry upload.';
      }
    }

    return NextResponse.json(
      { payment, ...(proofWarning ? { proofWarning } : {}) },
      { status: 201, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

