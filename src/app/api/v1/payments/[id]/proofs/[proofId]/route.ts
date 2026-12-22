import { NextResponse, type NextRequest } from 'next/server';
import { AuthorizationError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { createContainer } from '@/infrastructure/container';
import { prisma } from '@/infrastructure/prisma/client';
import { getStorageProvider } from '@/infrastructure/storage';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; proofId: string }> },
) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireCapability('VIEW_PAYMENT_PROOF');
    const { id, proofId } = await context.params;

    if (!UUID_REGEX.test(proofId)) {
      throw new ValidationError('Invalid proof identifier.');
    }

    const container = createContainer();
    const payment = await container.paymentRepo.findByIdOrCode(id);
    if (!payment) {
      throw new NotFoundError(`Payment ${id} not found.`);
    }

    if (session.user.role !== 'SUPER_ADMIN' && payment.recordedBy !== session.user.id) {
      throw new AuthorizationError('Access Denied: You may only view proofs for your own payments.');
    }

    const proofRow = await prisma.paymentProof.findUnique({ where: { id: proofId } });
    if (!proofRow || proofRow.paymentId !== payment.id) {
      throw new NotFoundError(`Proof ${proofId} not found.`);
    }

    const storage = getStorageProvider();
    const buffer = await storage.get(proofRow.storageKey);

    await container.auditLogRepo.append({
      userId: session.user.id,
      actorName: session.user.fullName,
      actionType: 'VIEW_PROOF',
      entityAffected: 'PAYMENTS',
      entityId: payment.paymentId,
      payload: { proofId: proofRow.id },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': proofRow.fileType,
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'x-request-id': meta.requestId,
      },
    });
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

