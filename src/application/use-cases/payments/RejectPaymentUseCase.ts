import 'server-only';
import type { Payment, User } from '@/domain/entities';
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import type { RequestAuditMeta } from '../shared/auditContext';

export class RejectPaymentUseCase {
  constructor(private readonly txManager: ITransactionManager) { }

  public async execute(
    paymentId: string,
    rejectionReason: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<Payment> {
    assertSuperAdmin(actor, 'Access Denied: Only Super Admin can reject payments.');

    const trimmedReason = rejectionReason?.trim() ?? '';
    if (!trimmedReason) {
      throw new ValidationError('Validation Error: Rejection reason is mandatory.');
    }
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      throw new ValidationError(
        'Validation Error: Rejection reason must be between 5 and 500 characters.',
      );
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const payment = await ctx.paymentRepo.findByIdOrCode(paymentId);
      if (!payment) {
        throw new NotFoundError(`Payment ${paymentId} not found.`);
      }

      if (payment.verificationStatus === 'VERIFIED') {
        throw new InvalidStateError(
          `Payment ${payment.paymentId} is already verified and cannot be rejected.`,
        );
      }
      if (payment.verificationStatus === 'REJECTED') {
        throw new InvalidStateError(`Payment ${payment.paymentId} has already been rejected.`);
      }

      const now = new Date();
      const rejectedPayment = await ctx.paymentRepo.rejectIfPending(
        payment.id,
        actor.id,
        now,
        trimmedReason,
      );
      if (!rejectedPayment) {
        const latest = await ctx.paymentRepo.findByIdOrCode(payment.id);
        if (latest?.verificationStatus === 'VERIFIED') {
          throw new InvalidStateError(
            `Payment ${payment.paymentId} is already verified and cannot be rejected.`,
          );
        }
        throw new InvalidStateError(`Payment ${payment.paymentId} has already been rejected.`);
      }

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'REJECT_PAYMENT',
        entityAffected: 'PAYMENTS',
        entityId: rejectedPayment.paymentId,
        payload: {
          paymentId: rejectedPayment.paymentId,
          studentCode: rejectedPayment.studentCode,
          amount: rejectedPayment.paidAmount,
          reason: trimmedReason,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return rejectedPayment;
    });
  }
}

