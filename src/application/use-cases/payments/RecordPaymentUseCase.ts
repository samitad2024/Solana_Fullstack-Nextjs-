import 'server-only';
import Decimal from 'decimal.js-light';
import type { Payment, User } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import {
  ConflictError,
  InvalidStateError,
  NotFoundError,
  ValidationError,
} from '@/domain/errors/DomainError';
import { assertPermission } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { currentYearInAddis, formatAddisDate, todayInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import type { RecordPaymentDTO } from '../../dtos';
import { isPrismaUniqueViolation, type RequestAuditMeta } from '../shared/auditContext';

export type RecordPaymentResult = Payment & {
  isOverpaid: boolean;
};

export class RecordPaymentUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    data: RecordPaymentDTO,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<RecordPaymentResult> {
    assertPermission(actor, 'RECORD_PAYMENT_PENDING');

    let validatedAmount: string;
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

    if (!data.payerName || !data.payerName.trim()) {
      throw new ValidationError('Validation Error: Payer full name is required.');
    }
    if (!data.paidAccount || !data.paidAccount.trim()) {
      throw new ValidationError('Validation Error: Paid account / phone number is required.');
    }

    const todayStr = todayInAddis();
    const paymentDateStr = data.paymentDate?.trim() || todayStr;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDateStr)) {
      throw new ValidationError('Validation Error: Payment date must be in YYYY-MM-DD format.');
    }
    if (paymentDateStr > todayStr) {
      throw new ValidationError('Validation Error: Payment date cannot be in the future.');
    }

    const trimmedTx = data.transactionNumber?.trim() || null;
    const year = currentYearInAddis();

    try {
      return await this.txManager.runInTransaction(async (ctx) => {
        const student = await ctx.studentRepo.findByIdOrCode(data.studentId);
        if (!student) {
          throw new NotFoundError(
            `Validation Error: Student record "${data.studentId}" not found in database.`,
          );
        }

        if (student.status === 'CANCELLED' || student.status === 'ARCHIVED') {
          throw new InvalidStateError(
            `Cannot record payment for a ${student.status.toLowerCase()} trainee (${student.studentId}). Reactivate the trainee first.`,
          );
        }

        const regDateStr = formatAddisDate(student.registeredAt);
        if (paymentDateStr < regDateStr) {
          throw new ValidationError(
            "Validation Error: Payment date cannot precede the trainee's registration date.",
          );
        }

        if (trimmedTx) {
          const existingTx = await ctx.paymentRepo.findByTransactionNumber(trimmedTx);
          if (existingTx) {
            throw new ConflictError(
              `Duplicate Transaction: Transaction number "${trimmedTx}" is already registered in receipt ${existingTx.receiptNumber} (${existingTx.studentName}).`,
            );
          }
        }

        const { paymentId, receiptNumber } =
          await ctx.sequenceRepo.allocatePaymentAndReceiptCodes(year);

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
        const isOverpaid = Money.gt(validatedAmount, currentRemaining);
        const projectedRemaining = Money.max(
          Money.zero(),
          Money.sub(currentRemaining, validatedAmount),
        );

        const created = await ctx.paymentRepo.create({
          paymentId,
          studentId: student.id,
          studentName: getStudentFullName(student),
          studentCode: student.studentId,
          machineryCategory: student.machineryCategory,
          paymentCategory: data.paymentCategory,
          paidAmount: validatedAmount,
          remainingBalance: projectedRemaining,
          payerName: data.payerName.trim(),
          paidAccount: data.paidAccount.trim(),
          paymentMethod: data.paymentMethod,
          transactionNumber: trimmedTx,
          receiptNumber,
          paymentDate: new Date(`${paymentDateStr}T00:00:00Z`),
          recordedBy: actor.id,
        });

        await ctx.auditLogRepo.append({
          userId: actor.id,
          actorName: actor.fullName,
          actionType: 'RECORD_PAYMENT',
          entityAffected: 'PAYMENTS',
          entityId: paymentId,
          payload: {
            paymentId,
            studentId: student.studentId,
            amount: created.paidAmount,
            method: created.paymentMethod,
            txNumber: created.transactionNumber,
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
          requestId: meta?.requestId ?? null,
        });

        return {
          ...created,
          isOverpaid,
        };
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'transaction_number') && trimmedTx) {
        throw new ConflictError(
          `Duplicate Transaction: Transaction number "${trimmedTx}" is already registered.`,
        );
      }
      throw err;
    }
  }
}
