import 'server-only';
import type { Payment, User } from '@/domain/entities';
import { InvalidStateError, NotFoundError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { Money } from '@/lib/format/money';
import type { RequestAuditMeta } from '../shared/auditContext';

export class VerifyPaymentUseCase {
  constructor(private readonly txManager: ITransactionManager) { }

  public async execute(
    paymentId: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<Payment> {
    assertSuperAdmin(actor, 'Access Denied: Only Super Admin can verify payments.');

    return this.txManager.runInTransaction(async (ctx) => {
      const payment = await ctx.paymentRepo.findByIdOrCode(paymentId);
      if (!payment) {
        throw new NotFoundError(`Payment ${paymentId} not found.`);
      }

      if (payment.verificationStatus === 'VERIFIED') {
        throw new InvalidStateError(`Payment ${payment.paymentId} is already verified.`);
      }
      if (payment.verificationStatus === 'REJECTED') {
        throw new InvalidStateError(
          `Payment ${payment.paymentId} was rejected and cannot be verified. Please record a corrected entry.`,
        );
      }
      if (!payment.studentId) {
        throw new InvalidStateError(
          `Payment ${payment.paymentId} belongs to a purged student record and cannot be verified.`,
        );
      }

      // Serialize concurrent verifications for the same trainee to prevent lost balance updates.
      if (ctx.studentRepo.lockById) {
        await ctx.studentRepo.lockById(payment.studentId);
      }

      const now = new Date();
      const verifiedPayment = await ctx.paymentRepo.verifyIfPending(payment.id, actor.id, now);
      if (!verifiedPayment) {
        const latest = await ctx.paymentRepo.findByIdOrCode(payment.id);
        if (latest?.verificationStatus === 'REJECTED') {
          throw new InvalidStateError(
            `Payment ${payment.paymentId} was rejected and cannot be verified. Please record a corrected entry.`,
          );
        }
        throw new InvalidStateError(`Payment ${payment.paymentId} is already verified.`);
      }

      const student = await ctx.studentRepo.findByIdOrCode(payment.studentId);
      let finalPayment = verifiedPayment;

      if (student) {
        const allStudentPayments = await ctx.paymentRepo.findByStudentId(student.id);
        let totalVerified = Money.zero();
        for (const p of allStudentPayments) {
          if (p.verificationStatus === 'VERIFIED') {
            totalVerified = Money.add(totalVerified, p.paidAmount);
          }
        }

        const newRemainingBalance = Money.max(
          Money.zero(),
          Money.sub(student.totalFee, totalVerified),
        );

        await ctx.paymentRepo.updateRemainingBalance(verifiedPayment.id, newRemainingBalance);
        await ctx.studentRepo.update(student.id, { remainingBalance: newRemainingBalance });
        finalPayment = {
          ...verifiedPayment,
          remainingBalance: newRemainingBalance,
        };
      }

      const isSelfVerification = payment.recordedBy === actor.id;

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'VERIFY_PAYMENT',
        entityAffected: 'PAYMENTS',
        entityId: finalPayment.paymentId,
        payload: {
          paymentId: finalPayment.paymentId,
          studentCode: finalPayment.studentCode,
          amount: finalPayment.paidAmount,
          verifiedAt: now.toISOString(),
          ...(isSelfVerification ? { SELF_VERIFICATION: true } : {}),
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return finalPayment;
    });
  }
}

