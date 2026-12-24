import 'server-only';
import type { User } from '@/domain/entities';
import { enrichStudentWithLedger, enrichStudentWithTotals } from '@/domain/entities';
import { InvalidStateError, NotFoundError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { formatETB, Money } from '@/lib/format/money';
import type { RequestAuditMeta } from '../shared/auditContext';

export interface ArchiveStudentsOptions {
  note?: string;
  acknowledgeOutstandingBalance?: boolean;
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

      const flagged: Array<{
        studentCode: string;
        remainingBalance: string;
        pendingPaidAmount: string;
      }> = [];
      const targetIds = targetStudents.map((s) => s.id);
      const ledgerSummaries = ctx.paymentRepo.getLedgerSummariesByStudentIds
        ? await ctx.paymentRepo.getLedgerSummariesByStudentIds(targetIds)
        : null;

      for (const s of targetStudents) {
        const ledger = ledgerSummaries
          ? enrichStudentWithTotals(
              s,
              ledgerSummaries.get(s.id) ?? {
                verifiedPaidAmount: Money.zero(),
                pendingPaidAmount: Money.zero(),
              },
            )
          : enrichStudentWithLedger(s, await ctx.paymentRepo.findByStudentId(s.id));
        const hasOutstanding = Money.gt(ledger.remainingBalance, Money.zero());
        const hasPending = Money.gt(ledger.pendingPaidAmount, Money.zero());
        if (hasOutstanding || hasPending) {
          flagged.push({
            studentCode: s.studentId,
            remainingBalance: ledger.remainingBalance,
            pendingPaidAmount: ledger.pendingPaidAmount,
          });
        }
      }

      if (flagged.length > 0 && !options?.acknowledgeOutstandingBalance) {
        const summary = flagged
          .map((item) => {
            const parts: string[] = [];
            if (Money.gt(item.remainingBalance, Money.zero())) {
              parts.push(`${formatETB(item.remainingBalance)} remaining`);
            }
            if (Money.gt(item.pendingPaidAmount, Money.zero())) {
              parts.push(`${formatETB(item.pendingPaidAmount)} pending`);
            }
            return `${item.studentCode} (${parts.join(', ')})`;
          })
          .join('; ');
        throw new InvalidStateError(
          `Cannot archive trainee(s) with unpaid balances or pending payments: ${summary}. New payments are blocked while archived. Confirm the exception to proceed.`,
        );
      }

      const now = new Date();
      const archivedCount = await ctx.studentRepo.archiveMany(
        targetStudents.map((s) => s.id),
        now,
      );

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'ARCHIVE_COC_STUDENTS',
        entityAffected: 'STUDENTS',
        entityId: `BATCH-${Date.now()}`,
        payload: {
          archivedCount,
          archivedAt: now.toISOString(),
          studentIds,
          studentCodes: targetStudents.map((s) => s.studentId),
          ...(trimmedNote ? { note: trimmedNote } : {}),
          ...(flagged.length > 0 ? { acknowledgedOutstanding: flagged } : {}),
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return archivedCount;
    });
  }
}
