import 'server-only';
import type { User } from '@/domain/entities';
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import type { RequestAuditMeta } from '../shared/auditContext';

export interface ArchiveStudentsOptions {
  note?: string;
}

export class ArchiveCompletedCOCStudentsUseCase {
  constructor(private readonly txManager: ITransactionManager) {}

  public async execute(
    studentIds: string[],
    actor: User,
    options?: ArchiveStudentsOptions,
    meta?: RequestAuditMeta,
  ): Promise<number> {
    assertSuperAdmin(
      actor,
      'Access Denied: Only Super Admin can archive completed COC student records.',
    );

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      throw new ValidationError('Validation Error: Select at least one candidate to archive.');
    }

    const trimmedNote = options?.note?.trim();

    return this.txManager.runInTransaction(async (ctx) => {
      const targetStudents = await ctx.studentRepo.findByIdsOrCodes(studentIds);
      if (targetStudents.length === 0) {
        throw new NotFoundError('No matching candidates found to archive.');
      }

      for (const s of targetStudents) {
        if (s.status !== 'COC_READY') {
          throw new InvalidStateError(
            `Only COC_READY candidates can be archived. ${s.studentId} is ${s.status}.`,
          );
        }
      }

      const archivedCount = await ctx.studentRepo.archiveMany(targetStudents.map((s) => s.id));

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'ARCHIVE_COC_STUDENTS',
        entityAffected: 'STUDENTS',
        entityId: `BATCH-${Date.now()}`,
        payload: {
          archivedCount,
          studentIds,
          studentCodes: targetStudents.map((s) => s.studentId),
          ...(trimmedNote ? { note: trimmedNote } : {}),
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return archivedCount;
    });
  }
}
