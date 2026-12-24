import 'server-only';
import type { SystemStats } from '@/domain/entities';
import { prisma, type PrismaClientOrTx } from '@/infrastructure/prisma/client';
import { Money } from '@/lib/format/money';

export class GetSystemStatsUseCase {
  constructor(private readonly db: PrismaClientOrTx = prisma) { }

  public async execute(): Promise<SystemStats> {
    const [
      totalStudents,
      activeStudents,
      cocReadyStudents,
      pendingAgg,
      verifiedAgg,
      outstandingAgg,
    ] = await Promise.all([
      this.db.student.count({ where: { status: { not: 'ARCHIVED' } } }),
      this.db.student.count({ where: { status: 'ACTIVE' } }),
      this.db.student.count({ where: { status: 'COC_READY' } }),
      this.db.payment.aggregate({
        where: { verificationStatus: 'PENDING' },
        _count: { _all: true },
        _sum: { paidAmount: true },
      }),
      this.db.payment.aggregate({
        where: {
          verificationStatus: 'VERIFIED',
          student: { status: { in: ['ACTIVE', 'COC_READY'] } },
        },
        _sum: { paidAmount: true },
      }),
      this.db.student.aggregate({
        where: { status: { not: 'ARCHIVED' } },
        _sum: { remainingBalance: true },
      }),
    ]);

    return {
      totalStudents,
      activeStudents,
      cocReadyStudents,
      pendingApprovalsCount: pendingAgg._count._all,
      pendingApprovalsAmount: Money.fromPrisma(pendingAgg._sum.paidAmount),
      totalVerifiedCollected: Money.fromPrisma(verifiedAgg._sum.paidAmount),
      totalOutstandingBalance: Money.fromPrisma(outstandingAgg._sum.remainingBalance),
    };
  }
}

