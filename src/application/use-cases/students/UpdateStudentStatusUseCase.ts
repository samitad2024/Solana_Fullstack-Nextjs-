import 'server-only';
import type { Student, StudentStatus, User } from '@/domain/entities';
import { enrichStudentWithLedger } from '@/domain/entities';
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { formatETB, Money } from '@/lib/format/money';
import type { RequestAuditMeta } from '../shared/auditContext';

const VALID_STATUSES: StudentStatus[] = ['ACTIVE', 'COC_READY', 'CANCELLED', 'ARCHIVED'];

export interface UpdateStudentStatusOptions {
  acknowledgeOutstandingBalance?: boolean;
}

export class UpdateStudentStatusUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    studentId: string,
    newStatus: StudentStatus,
    actor: User,
    options?: UpdateStudentStatusOptions,
    meta?: RequestAuditMeta,
  ): Promise<Student> {
    assertSuperAdmin(actor, 'Access Denied: Only Super Admin can change student lifecycle status.');

    if (!newStatus || !VALID_STATUSES.includes(newStatus)) {
      throw new ValidationError(
        'Valid student status is required (ACTIVE, COC_READY, CANCELLED, ARCHIVED).',
      );
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const student = await ctx.studentRepo.findByIdOrCode(studentId);
      if (!student) {
        throw new NotFoundError(`Student ${studentId} not found.`);
      }

      const studentPayments = await ctx.paymentRepo.findByStudentId(student.id);
      const ledger = enrichStudentWithLedger(student, studentPayments);

      let acknowledgedOutstandingAmount: string | undefined;

      if (newStatus === 'COC_READY') {
        const hasOutstanding = Money.gt(ledger.remainingBalance, Money.zero());
        const hasPending = Money.gt(ledger.pendingPaidAmount, Money.zero());

        if (hasOutstanding && !options?.acknowledgeOutstandingBalance) {
          throw new InvalidStateError(
            `Trainee ${student.studentId} still has an outstanding balance of ${formatETB(ledger.remainingBalance)}. Confirm the exception to proceed.`,
          );
        }
        if (hasPending && !options?.acknowledgeOutstandingBalance) {
          throw new InvalidStateError(
            `Trainee ${student.studentId} has pending payments (${formatETB(ledger.pendingPaidAmount)}) awaiting verification. Confirm the exception to proceed.`,
          );
        }
        if (hasOutstanding || hasPending) {
          acknowledgedOutstandingAmount = ledger.remainingBalance;
        }
      }

      const previousStatus = student.status;
      const now = new Date();
      const cocTransitionAt =
        newStatus === 'COC_READY'
          ? now
          : newStatus === 'ACTIVE'
            ? null
            : student.cocTransitionAt
              ? new Date(student.cocTransitionAt)
              : null;

      const updatedStudent = await ctx.studentRepo.update(student.id, {
        status: newStatus,
        cocTransitionAt,
      });

      const actionType =
        newStatus === 'COC_READY'
          ? 'MOVE_TO_COC_READY'
          : newStatus === 'ARCHIVED'
            ? 'ARCHIVE_STUDENT'
            : newStatus === 'CANCELLED'
              ? 'CANCEL_STUDENT'
              : 'REVERT_TO_ACTIVE';

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType,
        entityAffected: 'STUDENTS',
        entityId: updatedStudent.studentId,
        payload: {
          previousStatus,
          newStatus,
          cocTransitionAt: updatedStudent.cocTransitionAt,
          ...(acknowledgedOutstandingAmount !== undefined ? { acknowledgedOutstandingAmount } : {}),
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return enrichStudentWithLedger(updatedStudent, studentPayments);
    });
  }
}
