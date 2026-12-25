import 'server-only';
import Decimal from 'decimal.js-light';
import type { Payment, User } from '@/domain/entities';
import {
  AuthorizationError,
  ConflictError,
  InvalidStateError,
  NotFoundError,
  ValidationError,
} from '@/domain/errors/DomainError';
import { assertPermission } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager, UpdatePaymentInput } from '@/domain/ports';
import { formatAddisDate, todayInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import type { UpdatePaymentDTO } from '../../dtos';
import { isPrismaUniqueViolation, type RequestAuditMeta } from '../shared/auditContext';

export class UpdatePaymentUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    paymentId: string,
    data: UpdatePaymentDTO,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<Payment> {
    assertPermission(actor, 'RECORD_PAYMENT_PENDING');

    let validatedAmount: string | undefined;
    if (data.paidAmount !== undefined) {
      try {
        const raw = String(data.paidAmount ?? '')
          .trim()
          .replace(/,/g, '');
        if (!raw || !/^\d+(\.\d{1,2})?$/.test(raw) || new Decimal(raw).lte(0)) {
          throw new Error('invalid');
        }
        validatedAmount = Money.fromInput(raw);
        if (Money.gt(validatedAmount, '9999999999.99')) {
          throw new Error('overflow');
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'overflow') {
          throw new ValidationError(
            'Validation Error: Payment amount exceeds maximum allowed value.',
          );
        }
        throw new ValidationError(
          'Validation Error: Payment amount must be a valid positive number greater than 0 ETB.',
        );
      }
    }

    if (data.payerName !== undefined && !data.payerName.trim()) {
      throw new ValidationError('Validation Error: Payer full name is required.');
    }
    if (data.paidAccount !== undefined && !data.paidAccount.trim()) {
      throw new ValidationError('Validation Error: Paid account / phone number is required.');
    }

    const todayStr = todayInAddis();
    let paymentDateStr: string | undefined;
    if (data.paymentDate !== undefined) {
      paymentDateStr = data.paymentDate.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDateStr)) {
        throw new ValidationError('Validation Error: Payment date must be in YYYY-MM-DD format.');
      }
      if (paymentDateStr > todayStr) {
        throw new ValidationError('Validation Error: Payment date cannot be in the future.');
      }
    }

    const nextTx =
      data.transactionNumber !== undefined
        ? data.transactionNumber?.trim() || null
        : undefined;

    try {
      return await this.txManager.runInTransaction(async (ctx) => {
        const payment = await ctx.paymentRepo.findByIdOrCode(paymentId);
        if (!payment) {
          throw new NotFoundError(`Payment ${paymentId} not found.`);
        }

        if (actor.role !== 'SUPER_ADMIN' && payment.recordedBy !== actor.id) {
          throw new AuthorizationError(
            'Access Denied: Sub-Admins can only edit pending payments they recorded.',
          );
        }

        if (payment.verificationStatus === 'VERIFIED') {
          throw new InvalidStateError(
            `Payment ${payment.paymentId} is already verified and cannot be edited.`,
          );
        }
        if (payment.verificationStatus === 'REJECTED') {
          throw new InvalidStateError(
            `Payment ${payment.paymentId} was rejected and cannot be edited. Record a new corrected entry instead.`,
          );
        }
        if (!payment.studentId) {
          throw new InvalidStateError(
            `Payment ${payment.paymentId} belongs to a purged student record and cannot be edited.`,
          );
        }

        const student = await ctx.studentRepo.findByIdOrCode(payment.studentId);
        if (!student) {
          throw new NotFoundError(
            `Validation Error: Student record "${payment.studentId}" not found in database.`,
          );
        }

        if (student.status === 'CANCELLED' || student.status === 'ARCHIVED') {
          throw new InvalidStateError(
            `Cannot edit payment for a ${student.status.toLowerCase()} trainee (${student.studentId}). Reactivate the trainee first.`,
          );
        }

        if (paymentDateStr !== undefined) {
          const regDateStr = formatAddisDate(student.registeredAt);
          if (paymentDateStr < regDateStr) {
            throw new ValidationError(
              "Validation Error: Payment date cannot precede the trainee's registration date.",
            );
          }
        }

        if (nextTx !== undefined && nextTx !== null && nextTx !== payment.transactionNumber) {
          const existingTx = await ctx.paymentRepo.findByTransactionNumber(nextTx);
          if (existingTx && existingTx.id !== payment.id) {
            throw new ConflictError(
              `Duplicate Transaction: Transaction number "${nextTx}" is already registered in receipt ${existingTx.receiptNumber} (${existingTx.studentName}).`,
            );
          }
        }

        const before: Record<string, string | null> = {};
        const after: Record<string, string | null> = {};
        const patch: UpdatePaymentInput = {};

        if (
          data.paymentCategory !== undefined &&
          data.paymentCategory !== payment.paymentCategory
        ) {
          patch.paymentCategory = data.paymentCategory;
          before['paymentCategory'] = payment.paymentCategory;
          after['paymentCategory'] = data.paymentCategory;
        }
        if (validatedAmount !== undefined && validatedAmount !== payment.paidAmount) {
          patch.paidAmount = validatedAmount;
          before['paidAmount'] = payment.paidAmount;
          after['paidAmount'] = validatedAmount;
        }
        if (data.payerName !== undefined && data.payerName.trim() !== payment.payerName) {
          patch.payerName = data.payerName.trim();
          before['payerName'] = payment.payerName;
          after['payerName'] = patch.payerName;
        }
        if (data.paidAccount !== undefined && data.paidAccount.trim() !== payment.paidAccount) {
          patch.paidAccount = data.paidAccount.trim();
          before['paidAccount'] = payment.paidAccount;
          after['paidAccount'] = patch.paidAccount;
        }
        if (data.paymentMethod !== undefined && data.paymentMethod !== payment.paymentMethod) {
          patch.paymentMethod = data.paymentMethod;
          before['paymentMethod'] = payment.paymentMethod;
          after['paymentMethod'] = data.paymentMethod;
        }
        if (nextTx !== undefined && nextTx !== payment.transactionNumber) {
          patch.transactionNumber = nextTx;
          before['transactionNumber'] = payment.transactionNumber;
          after['transactionNumber'] = nextTx;
        }
        if (paymentDateStr !== undefined && paymentDateStr !== payment.paymentDate) {
          patch.paymentDate = new Date(`${paymentDateStr}T00:00:00Z`);
          before['paymentDate'] = payment.paymentDate;
          after['paymentDate'] = paymentDateStr;
        }

        if (Object.keys(patch).length === 0) {
          return payment;
        }

        if (patch.paidAmount !== undefined) {
          const studentPayments = await ctx.paymentRepo.findByStudentId(student.id);
          let liveVerifiedPaid = Money.zero();
          for (const p of studentPayments) {
            if (p.verificationStatus === 'VERIFIED') {
              liveVerifiedPaid = Money.add(liveVerifiedPaid, p.paidAmount);
            }
          }
          const currentRemaining = Money.max(
            Money.zero(),
            Money.sub(student.totalFee, liveVerifiedPaid),
          );
          patch.remainingBalance = Money.max(
            Money.zero(),
            Money.sub(currentRemaining, patch.paidAmount),
          );
        }

        if (!ctx.paymentRepo.updateIfPending) {
          throw new Error('Payment repository does not implement updateIfPending.');
        }

        const updated = await ctx.paymentRepo.updateIfPending(payment.id, patch);
        if (!updated) {
          const latest = await ctx.paymentRepo.findByIdOrCode(payment.id);
          if (latest?.verificationStatus === 'VERIFIED') {
            throw new InvalidStateError(
              `Payment ${payment.paymentId} is already verified and cannot be edited.`,
            );
          }
          if (latest?.verificationStatus === 'REJECTED') {
            throw new InvalidStateError(
              `Payment ${payment.paymentId} was rejected and cannot be edited. Record a new corrected entry instead.`,
            );
          }
          throw new InvalidStateError(
            `Payment ${payment.paymentId} is no longer pending and cannot be edited.`,
          );
        }

        await ctx.auditLogRepo.append({
          userId: actor.id,
          actorName: actor.fullName,
          actionType: 'UPDATE_PAYMENT',
          entityAffected: 'PAYMENTS',
          entityId: updated.paymentId,
          payload: {
            paymentId: updated.paymentId,
            studentCode: updated.studentCode,
            before,
            after,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
          requestId: meta?.requestId ?? null,
        });

        return updated;
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'transaction_number') && nextTx) {
        throw new ConflictError(
          `Duplicate Transaction: Transaction number "${nextTx}" is already registered.`,
        );
      }
      throw err;
    }
  }
}
