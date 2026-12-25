import 'server-only';
import type { User } from '@/domain/entities';
import { enrichStudentWithLedger, enrichStudentWithTotals, getStudentFullName } from '@/domain/entities';
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { Money } from '@/lib/format/money';
import type { RequestAuditMeta } from '../shared/auditContext';

export function getPermanentDeleteConfirmationPhrase(targetCodes: string[]): string {
  if (targetCodes.length === 1 && targetCodes[0]) {
    return `DELETE ${targetCodes[0]}`;
  }
  return `DELETE ${targetCodes.length} TRAINEES`;
}

export interface PermanentDeleteResult {
  deletedCount: number;
  retainedPaymentsCount: number;
  studentCodes: string[];
}

export class PermanentDeleteStudentsUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    studentIds: string[],
    confirmation: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<PermanentDeleteResult> {
    assertSuperAdmin(
      actor,
      'Access Denied: Only Super Admin can permanently delete trainee records.',
    );

    const uniqueIds = Array.from(new Set(studentIds.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new ValidationError('Validation Error: Select at least one trainee to delete.');
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const targetStudents = await ctx.studentRepo.findByIdsOrCodes(uniqueIds);
      if (targetStudents.length !== uniqueIds.length) {
        throw new NotFoundError('One or more selected trainees could not be found.');
      }

      for (const s of targetStudents) {
        if (s.status !== 'ARCHIVED' && s.status !== 'CANCELLED') {
          throw new InvalidStateError(
            `Only ARCHIVED or CANCELLED trainees can be permanently deleted. ${s.studentId} is ${s.status}.`,
          );
        }
      }

      const expectedPhrase = getPermanentDeleteConfirmationPhrase(
        targetStudents.map((s) => s.studentId),
      );
      if (confirmation.trim() !== expectedPhrase) {
        throw new ValidationError(`Confirmation mismatch: type "${expectedPhrase}" exactly.`);
      }

      const targetIds = targetStudents.map((s) => s.id);
      const summaries = ctx.paymentRepo.getLedgerSummariesByStudentIds
        ? await ctx.paymentRepo.getLedgerSummariesByStudentIds(targetIds)
        : null;

      let totalVerifiedPaid = Money.zero();
      let totalOutstanding = Money.zero();
      const pendingCodes: string[] = [];

      for (const s of targetStudents) {
        const ledger = summaries
          ? enrichStudentWithTotals(
              s,
              summaries.get(s.id) ?? {
                verifiedPaidAmount: Money.zero(),
                pendingPaidAmount: Money.zero(),
              },
            )
          : enrichStudentWithLedger(s, await ctx.paymentRepo.findByStudentId(s.id));

        if (Money.gt(ledger.pendingPaidAmount, Money.zero())) {
          pendingCodes.push(s.studentId);
        }
        totalVerifiedPaid = Money.add(totalVerifiedPaid, ledger.verifiedPaidAmount);
        totalOutstanding = Money.add(totalOutstanding, ledger.remainingBalance);
      }

      if (pendingCodes.length > 0) {
        throw new InvalidStateError(
          `Cannot permanently delete trainee(s) with pending payments awaiting verification: ${pendingCodes.join(', ')}. Verify or reject pending payments first.`,
        );
      }

      let retainedPaymentsCount = 0;
      for (const student of targetStudents) {
        const detached = await ctx.paymentRepo.detachFromPurgedStudent(
          student.id,
          {
            studentId: student.id,
            studentCode: student.studentId,
            fullName: getStudentFullName(student),
            machineryCategory: student.machineryCategory,
            licenseType: student.licenseType,
            program: student.program,
          },
          student.status,
        );
        retainedPaymentsCount += detached;
      }

      const deletedCount = await ctx.studentRepo.deleteMany(targetIds);
      const studentCodes = targetStudents.map((s) => s.studentId);

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'PERMANENT_DELETE_STUDENTS',
        entityAffected: 'STUDENTS',
        entityId: studentCodes.length === 1 ? studentCodes[0]! : `BATCH-${Date.now()}`,
        payload: {
          deletedCount,
          studentIds: targetIds,
          studentCodes,
          statuses: targetStudents.map((s) => ({ code: s.studentId, status: s.status })),
          retainedPaymentsCount,
          totalVerifiedPaid,
          totalOutstanding,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return { deletedCount, retainedPaymentsCount, studentCodes };
    });
  }
}
