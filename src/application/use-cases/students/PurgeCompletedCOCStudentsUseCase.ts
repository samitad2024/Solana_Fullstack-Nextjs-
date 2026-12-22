import 'server-only';
import type { User } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { InvalidStateError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import type { RequestAuditMeta } from '../shared/auditContext';

export class PurgeCompletedCOCStudentsUseCase {
  constructor(private readonly txManager: ITransactionManager) { }

  public async execute(
    studentIds: string[],
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<number> {
    assertSuperAdmin(
      actor,
      'Access Denied: Only Super Admin can purge completed COC student records.',
    );

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      throw new ValidationError('Validation Error: Select at least one candidate to purge.');
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const targetStudents = await ctx.studentRepo.findByIdsOrCodes(studentIds);

      for (const s of targetStudents) {
        if (s.status !== 'COC_READY') {
          throw new InvalidStateError(
            `Only COC_READY candidates can be purged. ${s.studentId} is ${s.status}.`,
          );
        }
      }

      let retainedPaymentsCount = 0;
      for (const student of targetStudents) {
        const detached = await ctx.paymentRepo.detachFromPurgedStudent(student.id, {
          studentId: student.id,
          studentCode: student.studentId,
          fullName: getStudentFullName(student),
          machineryCategory: student.machineryCategory,
          licenseType: student.licenseType,
          program: student.program,
        });
        retainedPaymentsCount += detached;
      }

      const purgedCount = await ctx.studentRepo.deleteMany(targetStudents.map((s) => s.id));

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'PURGE_COC_STUDENTS',
        entityAffected: 'STUDENTS',
        entityId: `BATCH-${Date.now()}`,
        payload: {
          purgedCount,
          studentIds,
          studentCodes: targetStudents.map((s) => s.studentId),
          retainedPaymentsCount,
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return purgedCount;
    });
  }
}

