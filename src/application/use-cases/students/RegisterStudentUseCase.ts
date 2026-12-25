import 'server-only';
import Decimal from 'decimal.js-light';
import type { Payment, Student, User } from '@/domain/entities';
import { enrichStudentWithLedger, getStudentFullName } from '@/domain/entities';
import { ConflictError, ValidationError } from '@/domain/errors/DomainError';
import { assertPermission } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { currentYearInAddis, todayInAddis } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import type { RegisterStudentDTO } from '../../dtos';
import { personName } from '../../schemas';
import { isPrismaUniqueViolation, type RequestAuditMeta } from '../shared/auditContext';

export interface RegisterStudentResult {
  student: Student;
  payment?: Payment;
}

function formatAmountForMessage(amountFixed2: string): string {
  const num = Number(amountFixed2);
  return num.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
}

export class RegisterStudentUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    data: RegisterStudentDTO,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<RegisterStudentResult> {
    assertPermission(actor, 'REGISTER_STUDENT');

    if (!data.firstName?.trim() || !data.middleName?.trim() || !data.lastName?.trim()) {
      throw new ValidationError(
        'Validation Error: Student first name, middle name, and last name are all mandatory.',
      );
    }

    for (const part of [data.firstName, data.middleName, data.lastName]) {
      const parsedName = personName.safeParse(part);
      if (!parsedName.success) {
        throw new ValidationError(
          `Validation Error: ${parsedName.error.issues[0]?.message ?? 'Invalid name format.'}`,
        );
      }
    }

    if (!data.phone?.trim() || data.phone.trim().length < 9) {
      throw new ValidationError(
        'Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.',
      );
    }

    let totalFeeFixed: string;
    try {
      const raw = String(data.totalFee ?? '')
        .trim()
        .replace(/,/g, '');
      if (!raw || !/^\d+(\.\d{1,2})?$/.test(raw) || new Decimal(raw).lte(0)) {
        throw new Error('invalid');
      }
      totalFeeFixed = Money.fromInput(raw);
    } catch {
      throw new ValidationError(
        'Validation Error: Total training course fee must be greater than 0 ETB.',
      );
    }

    const hasInitialPayment = Boolean(data.initialPayment);
    let initAmountFixed: string | undefined;
    let initialPaymentDateStr: string | undefined;

    if (hasInitialPayment && data.initialPayment) {
      const rawInit = String(data.initialPayment.paidAmount ?? '')
        .trim()
        .replace(/,/g, '');
      if (!rawInit || !/^\d+(\.\d{1,2})?$/.test(rawInit) || new Decimal(rawInit).lte(0)) {
        throw new ValidationError(
          'Validation Error: Initial paid amount must be a positive number greater than 0 ETB.',
        );
      }
      initAmountFixed = Money.fromInput(rawInit);

      if (Money.gt(initAmountFixed, totalFeeFixed)) {
        throw new ValidationError(
          `Validation Error: Initial payment (${formatAmountForMessage(initAmountFixed)} ETB) cannot exceed the course fee (${formatAmountForMessage(totalFeeFixed)} ETB).`,
        );
      }

      if (!data.initialPayment.paidAccount?.trim()) {
        throw new ValidationError(
          'Validation Error: Paid account / sender phone number is required.',
        );
      }
      if (!data.initialPayment.payerName?.trim()) {
        throw new ValidationError(
          'Validation Error: Payer name is required for the initial payment.',
        );
      }

      const todayStr = todayInAddis();
      initialPaymentDateStr = data.initialPayment.paymentDate?.trim() || todayStr;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(initialPaymentDateStr)) {
        throw new ValidationError('Validation Error: Payment date must be in YYYY-MM-DD format.');
      }
      if (initialPaymentDateStr > todayStr) {
        throw new ValidationError('Validation Error: Payment date cannot be in the future.');
      }
      if (initialPaymentDateStr < todayStr) {
        throw new ValidationError(
          "Validation Error: Initial payment date cannot precede the trainee's registration date.",
        );
      }
    }

    const trimmedTx = data.initialPayment?.transactionNumber?.trim() || null;
    const year = currentYearInAddis();

    try {
      return await this.txManager.runInTransaction(async (ctx) => {
        if (hasInitialPayment && trimmedTx) {
          const existingTx = await ctx.paymentRepo.findByTransactionNumber(trimmedTx);
          if (existingTx) {
            throw new ConflictError(
              `Duplicate Transaction Number: "${trimmedTx}" already exists in payment record ${existingTx.paymentId} for student ${existingTx.studentName}.`,
            );
          }
        }

        const studentCode = await ctx.sequenceRepo.allocateStudentCode(year);
        const createdStudent = await ctx.studentRepo.create({
          studentId: studentCode,
          firstName: data.firstName.trim(),
          middleName: data.middleName.trim(),
          lastName: data.lastName.trim(),
          gender: data.gender.trim(),
          phone: data.phone.trim(),
          alternativePhone: data.alternativePhone?.trim() || null,
          emergencyContact: data.emergencyContact?.trim() || null,
          emergencyPhone: data.emergencyPhone?.trim() || null,
          program: (data.program ?? '').trim(),
          machineryCategory: (data.machineryCategory ?? '').trim(),
          licenseType: (data.licenseType ?? '').trim(),
          totalFee: totalFeeFixed,
          remainingBalance: totalFeeFixed,
          createdBy: actor.id,
        });

        let initialPaymentRecord: Payment | undefined;
        const payments: Payment[] = [];

        if (hasInitialPayment && data.initialPayment && initAmountFixed) {
          const { paymentId, receiptNumber } =
            await ctx.sequenceRepo.allocatePaymentAndReceiptCodes(year);
          const dateStr = initialPaymentDateStr ?? todayInAddis();
          const projectedRemaining = Money.max(
            Money.zero(),
            Money.sub(totalFeeFixed, initAmountFixed),
          );

          initialPaymentRecord = await ctx.paymentRepo.create({
            paymentId,
            studentId: createdStudent.id,
            studentName: getStudentFullName(createdStudent),
            studentCode: createdStudent.studentId,
            machineryCategory: createdStudent.machineryCategory,
            paymentCategory: 'FIRST_ROUND',
            paidAmount: initAmountFixed,
            remainingBalance: projectedRemaining,
            payerName: data.initialPayment.payerName.trim(),
            paidAccount: data.initialPayment.paidAccount.trim(),
            paymentMethod: data.initialPayment.paymentMethod,
            transactionNumber: trimmedTx,
            receiptNumber,
            paymentDate: new Date(`${dateStr}T00:00:00Z`),
            recordedBy: actor.id,
          });
          payments.push(initialPaymentRecord);
        }

        const enriched = enrichStudentWithLedger(createdStudent, payments);

        await ctx.auditLogRepo.append({
          userId: actor.id,
          actorName: actor.fullName,
          actionType: 'REGISTER_STUDENT',
          entityAffected: 'STUDENTS',
          entityId: studentCode,
          payload: {
            studentId: studentCode,
            fullName: getStudentFullName(createdStudent),
            category: createdStudent.machineryCategory,
            totalFee: createdStudent.totalFee,
            ...(initialPaymentRecord
              ? {
                  initialPaymentId: initialPaymentRecord.paymentId,
                  initialAmount: initialPaymentRecord.paidAmount,
                }
              : {}),
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
          requestId: meta?.requestId ?? null,
        });

        return {
          student: enriched,
          ...(initialPaymentRecord ? { payment: initialPaymentRecord } : {}),
        };
      });
    } catch (err) {
      if (isPrismaUniqueViolation(err, 'transaction_number') && trimmedTx) {
        throw new ConflictError(`Duplicate Transaction Number: "${trimmedTx}" already exists.`);
      }
      throw err;
    }
  }
}
