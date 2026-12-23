import 'server-only';
import type { PrismaClient } from '@/generated/prisma/client';
import type { ITransactionManager, TransactionContext } from '@/domain/ports';
import { prisma } from './client';
import { PrismaAuditLogRepository } from './AuditLogRepository';
import { PrismaPaymentRepository } from './PaymentRepository';
import { PrismaSequenceRepository } from './SequenceRepository';
import { PrismaStudentRepository } from './StudentRepository';
import { PrismaUserRepository } from './UserRepository';

export class PrismaTransactionManager implements ITransactionManager {
  constructor(private readonly db: PrismaClient = prisma) {}

  async runInTransaction<T>(fn: (ctx: TransactionContext) => Promise<T>): Promise<T> {
    return this.db.$transaction(
      async (tx) => {
        return fn({
          userRepo: new PrismaUserRepository(tx),
          studentRepo: new PrismaStudentRepository(tx),
          paymentRepo: new PrismaPaymentRepository(tx),
          auditLogRepo: new PrismaAuditLogRepository(tx),
          sequenceRepo: new PrismaSequenceRepository(tx),
        });
      },
      {
        maxWait: 10_000,
        timeout: 15_000,
      },
    );
  }
}
