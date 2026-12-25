'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  recordPaymentSchema,
  rejectPaymentSchema,
  updatePaymentSchema,
} from '@/application/schemas';
import { ConflictError, ValidationError } from '@/domain/errors/DomainError';
import type { Payment } from '@/domain/entities';
import { createContainer } from '@/infrastructure/container';
import { attachProofToPayment } from '@/infrastructure/storage/proof-service';
import { toActionError, type ActionResult } from '@/lib/http/action-result';
import { requireCapability } from '@/server/auth/require-capability';

async function getActionMeta() {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for');
  return {
    ipAddress: forwarded?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '127.0.0.1',
    userAgent: hdrs.get('user-agent')?.slice(0, 255) ?? null,
    requestId: hdrs.get('x-request-id') ?? null,
  };
}

export async function recordPaymentAction(
  formData: FormData,
): Promise<ActionResult<{ payment: Payment; proofWarning?: string }>> {
  try {
    const session = await requireCapability('RECORD_PAYMENT_PENDING');
    const parsed = recordPaymentSchema.parse({
      studentId: formData.get('studentId'),
      paymentCategory: formData.get('paymentCategory'),
      paidAmount: formData.get('paidAmount'),
      payerName: formData.get('payerName'),
      paidAccount: formData.get('paidAccount'),
      paymentMethod: formData.get('paymentMethod'),
      transactionNumber: formData.get('transactionNumber'),
      ...(formData.get('paymentDate') ? { paymentDate: formData.get('paymentDate') } : {}),
    });

    const meta = await getActionMeta();
    const container = createContainer();
    const payment = await container.recordPayment.execute(parsed, session.user, meta);

    let proofWarning: string | undefined;
    const fileEntry = formData.get('proof');
    if (fileEntry instanceof File && fileEntry.size > 0) {
      const rawBuffer = Buffer.from(await fileEntry.arrayBuffer());
      try {
        const proof = await attachProofToPayment({
          paymentUuid: payment.id,
          fileName: fileEntry.name,
          rawBuffer,
          actor: session.user,
          meta,
        });
        payment.proofs = [proof];
      } catch (err) {
        if (err instanceof ValidationError || err instanceof ConflictError) {
          throw err;
        }
        proofWarning = 'Payment recorded, but the proof could not be attached.';
      }
    }

    revalidatePath('/');
    revalidatePath('/students');
    if (payment.studentId) {
      revalidatePath(`/students/${payment.studentId}`);
    }
    revalidatePath('/verification');
    return {
      ok: true,
      data: { payment, ...(proofWarning ? { proofWarning } : {}) },
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updatePaymentAction(
  paymentId: string,
  input: unknown,
): Promise<ActionResult<Payment>> {
  try {
    const session = await requireCapability('RECORD_PAYMENT_PENDING');
    const parsed = updatePaymentSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const payment = await container.updatePayment.execute(paymentId, parsed, session.user, meta);

    revalidatePath('/');
    revalidatePath('/students');
    if (payment.studentId) {
      revalidatePath(`/students/${payment.studentId}`);
    }
    revalidatePath('/verification');
    revalidatePath('/reports/financial');
    return { ok: true, data: payment };
  } catch (err) {
    return toActionError(err);
  }
}

export async function verifyPaymentAction(paymentId: string): Promise<ActionResult<Payment>> {
  try {
    const session = await requireCapability(
      'VERIFY_PAYMENT',
      'Access Denied: Only Super Admin can verify payments.',
    );
    const meta = await getActionMeta();
    const container = createContainer();
    const payment = await container.verifyPayment.execute(paymentId, session.user, meta);

    revalidatePath('/');
    revalidatePath('/students');
    if (payment.studentId) {
      revalidatePath(`/students/${payment.studentId}`);
    }
    revalidatePath('/verification');
    revalidatePath('/reports/financial');
    return { ok: true, data: payment };
  } catch (err) {
    return toActionError(err);
  }
}

export async function rejectPaymentAction(
  paymentId: string,
  reason: string,
): Promise<ActionResult<Payment>> {
  try {
    const session = await requireCapability(
      'REJECT_PAYMENT',
      'Access Denied: Only Super Admin can reject payments.',
    );
    const parsed = rejectPaymentSchema.parse({ reason });
    const meta = await getActionMeta();
    const container = createContainer();
    const payment = await container.rejectPayment.execute(
      paymentId,
      parsed.reason,
      session.user,
      meta,
    );

    revalidatePath('/');
    revalidatePath('/students');
    if (payment.studentId) {
      revalidatePath(`/students/${payment.studentId}`);
    }
    revalidatePath('/verification');
    return { ok: true, data: payment };
  } catch (err) {
    return toActionError(err);
  }
}

