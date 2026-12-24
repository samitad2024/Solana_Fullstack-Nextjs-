import { describe, expect, it, vi } from 'vitest';
import { financialReportFiltersSchema } from '@/application/schemas';
import { GetPaymentsUseCase } from '@/application/use-cases/payments/GetPaymentsUseCase';
import { RecordPaymentUseCase } from '@/application/use-cases/payments/RecordPaymentUseCase';
import { GetCOCReadyReportUseCase } from '@/application/use-cases/reporting/GetCOCReadyReportUseCase';
import { GetSystemStatsUseCase } from '@/application/use-cases/reporting/GetSystemStatsUseCase';
import { ArchiveCompletedCOCStudentsUseCase } from '@/application/use-cases/students/ArchiveCompletedCOCStudentsUseCase';
import { UpdateStudentStatusUseCase } from '@/application/use-cases/students/UpdateStudentStatusUseCase';
import { ManageSubAdminUseCase } from '@/application/use-cases/users/ManageSubAdminUseCase';
import { mapPayment, PrismaPaymentRepository } from '@/infrastructure/prisma/PaymentRepository';
import { PrismaStudentRepository } from '@/infrastructure/prisma/StudentRepository';
import type { PrismaClientOrTx } from '@/infrastructure/prisma/client';
import { Prisma } from '@/generated/prisma/client';
import type { Payment, Student, User } from '@/domain/entities';
import { ConflictError, InvalidStateError } from '@/domain/errors/DomainError';
import type {
  IAuditLogRepository,
  IPaymentRepository,
  ISequenceRepository,
  IStudentRepository,
  ITransactionManager,
  IUserRepository,
  TransactionContext,
} from '@/domain/ports';

const superAdmin: User = {
  id: 'u-super',
  username: 'superadmin',
  email: 'super@solana.local',
  fullName: 'Super Admin',
  role: 'SUPER_ADMIN',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: null,
  failedLoginCount: 0,
  lockedUntil: null,
  createdByUserId: null,
  deactivatedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: 'stu-1',
    studentId: 'SOL-2026-00001',
    firstName: 'Abebe',
    middleName: 'Kebede',
    lastName: 'Tadesse',
    gender: 'Male',
    phone: '+251912345678',
    alternativePhone: null,
    emergencyContact: null,
    emergencyPhone: null,
    program: 'Heavy',
    machineryCategory: 'Excavator',
    licenseType: 'L3',
    status: 'ACTIVE',
    registeredAt: '2026-12-01T00:00:00.000Z',
    cocTransitionAt: null,
    archivedAt: null,
    createdBy: 'u-super',
    createdByName: 'Super Admin',
    totalFee: '50000.00',
    remainingBalance: '50000.00',
    verifiedPaidAmount: '0.00',
    pendingPaidAmount: '0.00',
    isOverpaid: false,
    overpaidAmount: '0.00',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePayment(id: string): Payment {
  return {
    id,
    paymentId: `SOL-PAY-2026-${id}`,
    studentId: 'stu-1',
    studentName: 'Abebe Kebede Tadesse',
    studentCode: 'SOL-2026-00001',
    machineryCategory: 'Excavator',
    paymentCategory: 'FIRST_ROUND',
    paidAmount: '1000.00',
    remainingBalance: '49000.00',
    payerName: 'Abebe',
    paidAccount: '0912345678',
    paymentMethod: 'CASH',
    transactionNumber: null,
    receiptNumber: `SOL-REC-2026-${id}`,
    paymentDate: '2026-12-10',
    verificationStatus: 'VERIFIED',
    rejectionReason: null,
    recordedBy: 'u-super',
    recordedByName: 'Super Admin',
    verifiedBy: 'u-super',
    verifiedByName: 'Super Admin',
    verifiedAt: '2026-12-10T12:00:00.000Z',
    studentStatus: null,
    studentStatusAtDeletion: null,
    studentSnapshot: null,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T12:00:00.000Z',
    proofs: [],
  };
}

describe('Financial & Governance Fixes', () => {
  it('financialReportFiltersSchema validates YYYY-MM-DD format and from <= to', () => {
    expect(financialReportFiltersSchema.safeParse({ from: 'invalid' }).success).toBe(false);
    expect(
      financialReportFiltersSchema.safeParse({ from: '2026-12-20', to: '2026-12-10' }).success,
    ).toBe(false);
    expect(
      financialReportFiltersSchema.safeParse({ from: '2026-12-01', to: '2026-12-20' }).success,
    ).toBe(true);
    expect(financialReportFiltersSchema.safeParse({ scope: 'current' }).success).toBe(true);
    expect(financialReportFiltersSchema.safeParse({ scope: 'archived' }).success).toBe(true);
    expect(financialReportFiltersSchema.safeParse({ scope: 'all' }).success).toBe(true);
    expect(financialReportFiltersSchema.safeParse({ scope: 'invalid' }).success).toBe(false);
    expect(financialReportFiltersSchema.safeParse({}).success).toBe(true);
  });

  it('RecordPaymentUseCase blocks payments for CANCELLED and ARCHIVED trainees', async () => {
    for (const status of ['CANCELLED', 'ARCHIVED'] as const) {
      const studentRepo = {
        findByIdOrCode: vi.fn(async () => makeStudent({ status })),
      } as unknown as IStudentRepository;

      const txManager: ITransactionManager = {
        runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
          fn({
            studentRepo,
            userRepo: {} as IUserRepository,
            paymentRepo: {} as IPaymentRepository,
            auditLogRepo: {} as IAuditLogRepository,
            sequenceRepo: {} as ISequenceRepository,
          }),
      };

      const useCase = new RecordPaymentUseCase(txManager);
      await expect(
        useCase.execute(
          {
            studentId: 'stu-1',
            paymentCategory: 'SECOND_ROUND',
            paidAmount: '5000',
            payerName: 'Abebe',
            paidAccount: '0912345678',
            paymentMethod: 'CASH',
            transactionNumber: null,
          },
          superAdmin,
        ),
      ).rejects.toThrow(InvalidStateError);
    }
  });

  it('GetPaymentsUseCase.getAllForReport pages through all pages instead of truncating at 100', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makePayment(`p1-${i}`));
    const page2 = Array.from({ length: 15 }, (_, i) => makePayment(`p2-${i}`));

    const paymentRepo = {
      findManyPaginated: vi.fn(async (q: { page?: number }) => {
        if (q.page === 1) {
          return { data: page1, page: 1, pageSize: 100, total: 115, totalPages: 2 };
        }
        return { data: page2, page: 2, pageSize: 100, total: 115, totalPages: 2 };
      }),
    } as unknown as IPaymentRepository;

    const useCase = new GetPaymentsUseCase(paymentRepo);
    const all = await useCase.getAllForReport({}, superAdmin);
    expect(all).toHaveLength(115);
    expect(all[0]?.id).toBe('p1-0');
    expect(all[114]?.id).toBe('p2-14');
  });

  it('GetCOCReadyReportUseCase pages through all COC_READY candidates without truncating at 100', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) =>
      makeStudent({
        id: `stu-1-${i}`,
        studentId: `SOL-2026-00${String(i).padStart(3, '0')}`,
        status: 'COC_READY',
        cocTransitionAt: '2026-12-10T00:00:00.000Z',
      }),
    );
    const page2 = Array.from({ length: 10 }, (_, i) =>
      makeStudent({
        id: `stu-2-${i}`,
        studentId: `SOL-2026-01${String(i).padStart(3, '0')}`,
        status: 'COC_READY',
        cocTransitionAt: '2026-12-10T00:00:00.000Z',
      }),
    );

    const studentRepo = {
      findManyPaginated: vi.fn(async (q: { page?: number }) => {
        if (q.page === 1) {
          return { data: page1, page: 1, pageSize: 100, total: 110, totalPages: 2 };
        }
        return { data: page2, page: 2, pageSize: 100, total: 110, totalPages: 2 };
      }),
    } as unknown as IStudentRepository;

    const paymentRepo = {
      findByStudentId: vi.fn(async () => []),
    } as unknown as IPaymentRepository;

    const useCase = new GetCOCReadyReportUseCase(studentRepo, paymentRepo);
    const result = await useCase.execute({});
    expect(result).toHaveLength(110);
  });

  it('ManageSubAdminUseCase.reactivate enforces MAX_SUB_ADMINS limit', async () => {
    const inactiveSub: User = {
      ...superAdmin,
      id: 'u-sub-inactive',
      username: 'sub_inactive',
      role: 'SUB_ADMIN',
      isActive: false,
    };

    const userRepo = {
      findById: vi.fn(async () => inactiveSub),
      countActiveSubAdmins: vi.fn(async () => 2),
      update: vi.fn(),
    } as unknown as IUserRepository;

    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          userRepo,
          studentRepo: {} as IStudentRepository,
          paymentRepo: {} as IPaymentRepository,
          auditLogRepo: {} as IAuditLogRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const useCase = new ManageSubAdminUseCase(txManager);
    await expect(useCase.reactivate(inactiveSub.id, superAdmin)).rejects.toThrow(ConflictError);
    expect(userRepo.update).not.toHaveBeenCalled();
  });

  it('GetSystemStatsUseCase scopes totalStudents, totalOutstandingBalance, and totalVerifiedCollected', async () => {
    const countMock = vi.fn(async () => 4);
    const studentAggregateMock = vi.fn(async () => ({
      _sum: { remainingBalance: new Prisma.Decimal('0.00') },
    }));
    const paymentAggregateMock = vi.fn(async () => ({
      _count: { _all: 0 },
      _sum: { paidAmount: new Prisma.Decimal('0.00') },
    }));
    const db = {
      student: { count: countMock, aggregate: studentAggregateMock },
      payment: { aggregate: paymentAggregateMock },
    } as unknown as PrismaClientOrTx;

    const stats = await new GetSystemStatsUseCase(db).execute();
    expect(stats.totalStudents).toBe(4);
    expect(countMock).toHaveBeenCalledWith({ where: { status: { not: 'ARCHIVED' } } });
    expect(countMock).toHaveBeenCalledWith({ where: { status: 'ACTIVE' } });
    expect(countMock).toHaveBeenCalledWith({ where: { status: 'COC_READY' } });
    expect(studentAggregateMock).toHaveBeenCalledWith({
      where: { status: { not: 'ARCHIVED' } },
      _sum: { remainingBalance: true },
    });
    expect(paymentAggregateMock).toHaveBeenCalledWith({
      where: {
        verificationStatus: 'VERIFIED',
        student: { status: { in: ['ACTIVE', 'COC_READY'] } },
      },
      _sum: { paidAmount: true },
    });
  });

  it('PrismaPaymentRepository filters studentScope for current, archived, and all', async () => {
    const countMock = vi.fn(async () => 0);
    const findManyMock = vi.fn(async () => []);
    const db = {
      payment: { count: countMock, findMany: findManyMock },
    } as unknown as PrismaClientOrTx;
    const repo = new PrismaPaymentRepository(db);

    await repo.findManyPaginated({ studentScope: 'current' });
    expect(countMock).toHaveBeenLastCalledWith({
      where: { student: { status: { in: ['ACTIVE', 'COC_READY'] } } },
    });

    await repo.findManyPaginated({ studentScope: 'archived' });
    expect(countMock).toHaveBeenLastCalledWith({
      where: { student: { status: 'ARCHIVED' } },
    });

    await repo.findManyPaginated({ studentScope: 'all' });
    expect(countMock).toHaveBeenLastCalledWith({ where: {} });
  });

  it('PrismaStudentRepository excludes ARCHIVED by default, supports ALL and ARCHIVED filters', async () => {
    const countMock = vi.fn(async () => 0);
    const findManyMock = vi.fn(async () => []);
    const db = {
      student: { count: countMock, findMany: findManyMock },
    } as unknown as PrismaClientOrTx;
    const repo = new PrismaStudentRepository(db);

    await repo.findManyPaginated({});
    expect(countMock).toHaveBeenLastCalledWith({ where: { status: { not: 'ARCHIVED' } } });

    await repo.findManyPaginated({ status: 'ALL' });
    expect(countMock).toHaveBeenLastCalledWith({ where: {} });

    await repo.findManyPaginated({ status: 'ARCHIVED' });
    expect(countMock).toHaveBeenLastCalledWith({ where: { status: 'ARCHIVED' } });
  });

  it('mapPayment exposes live studentStatus from joined student relation', () => {
    const baseRow = {
      id: 'p-1',
      paymentId: 'SOL-PAY-2026-00001',
      studentId: 'stu-1',
      studentName: 'Abebe Kebede Tadesse',
      studentCode: 'SOL-2026-00001',
      machineryCategory: 'Excavator',
      paymentCategory: 'FIRST_ROUND' as const,
      paidAmount: new Prisma.Decimal('1000.00'),
      remainingBalance: new Prisma.Decimal('0.00'),
      payerName: 'Abebe',
      paidAccount: '0912345678',
      paymentMethod: 'CASH' as const,
      transactionNumber: null,
      receiptNumber: 'SOL-REC-2026-00001',
      paymentDate: new Date('2026-12-10T00:00:00.000Z'),
      verificationStatus: 'VERIFIED' as const,
      rejectionReason: null,
      recordedBy: 'u-super',
      verifiedBy: 'u-super',
      verifiedAt: new Date('2026-12-10T12:00:00.000Z'),
      studentStatusAtDeletion: null,
      studentSnapshot: null,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
      updatedAt: new Date('2026-12-10T12:00:00.000Z'),
      recorder: { fullName: 'Super Admin' },
      verifier: { fullName: 'Super Admin' },
      proofs: [],
    };

    expect(mapPayment({ ...baseRow, student: { status: 'ARCHIVED' } }).studentStatus).toBe(
      'ARCHIVED',
    );
    expect(mapPayment({ ...baseRow, student: null }).studentStatus).toBeNull();
  });

  it('ArchiveCompletedCOCStudentsUseCase guards unpaid/pending balances and stamps archivedAt', async () => {
    const unpaidCoc = makeStudent({
      status: 'COC_READY',
      totalFee: '50000.00',
      remainingBalance: '50000.00',
    });
    const archiveMany = vi.fn(async () => 1);
    const appendAudit = vi.fn(async () => ({}));
    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          studentRepo: {
            findByIdsOrCodes: vi.fn(async () => [unpaidCoc]),
            archiveMany,
          } as unknown as IStudentRepository,
          paymentRepo: {
            findByStudentId: vi.fn(async () => []),
          } as unknown as IPaymentRepository,
          auditLogRepo: { append: appendAudit } as unknown as IAuditLogRepository,
          userRepo: {} as IUserRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const useCase = new ArchiveCompletedCOCStudentsUseCase(txManager);
    await expect(useCase.execute([unpaidCoc.id], superAdmin)).rejects.toThrow(InvalidStateError);
    expect(archiveMany).not.toHaveBeenCalled();

    const count = await useCase.execute([unpaidCoc.id], superAdmin, {
      acknowledgeOutstandingBalance: true,
      note: 'Waived balance',
    });
    expect(count).toBe(1);
    expect(archiveMany).toHaveBeenCalledTimes(1);
    const [archivedIds, archivedAt] = archiveMany.mock.calls[0] as unknown as [string[], Date];
    expect(archivedIds).toEqual([unpaidCoc.id]);
    expect(archivedAt).toBeInstanceOf(Date);
    expect(appendAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'ARCHIVE_COC_STUDENTS',
        payload: expect.objectContaining({
          archivedAt: archivedAt.toISOString(),
          note: 'Waived balance',
          acknowledgedOutstanding: [
            {
              studentCode: unpaidCoc.studentId,
              remainingBalance: '50000.00',
              pendingPaidAmount: '0.00',
            },
          ],
        }),
      }),
    );
  });

  it('UpdateStudentStatusUseCase guards unpaid archive, sets/preserves/clears archivedAt', async () => {
    const existingArchivedAt = '2026-11-01T10:00:00.000Z';
    let currentStudent = makeStudent({
      status: 'COC_READY',
      totalFee: '50000.00',
      remainingBalance: '50000.00',
      cocTransitionAt: '2026-10-01T00:00:00.000Z',
    });
    const updateMock = vi.fn(async (_id: string, input: Record<string, unknown>) => {
      currentStudent = {
        ...currentStudent,
        status: (input['status'] as Student['status']) ?? currentStudent.status,
        cocTransitionAt:
          input['cocTransitionAt'] instanceof Date
            ? input['cocTransitionAt'].toISOString()
            : input['cocTransitionAt'] === null
              ? null
              : currentStudent.cocTransitionAt,
        archivedAt:
          input['archivedAt'] instanceof Date
            ? input['archivedAt'].toISOString()
            : input['archivedAt'] === null
              ? null
              : currentStudent.archivedAt,
      };
      return currentStudent;
    });
    const appendAudit = vi.fn(async () => ({}));
    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          studentRepo: {
            findByIdOrCode: vi.fn(async () => currentStudent),
            update: updateMock,
          } as unknown as IStudentRepository,
          paymentRepo: {
            findByStudentId: vi.fn(async () => []),
          } as unknown as IPaymentRepository,
          auditLogRepo: { append: appendAudit } as unknown as IAuditLogRepository,
          userRepo: {} as IUserRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const useCase = new UpdateStudentStatusUseCase(txManager);
    await expect(useCase.execute(currentStudent.id, 'ARCHIVED', superAdmin)).rejects.toThrow(
      InvalidStateError,
    );

    const archived = await useCase.execute(currentStudent.id, 'ARCHIVED', superAdmin, {
      acknowledgeOutstandingBalance: true,
    });
    expect(archived.archivedAt).not.toBeNull();

    // Preserves original archivedAt when already ARCHIVED
    currentStudent = { ...currentStudent, archivedAt: existingArchivedAt };
    const stillArchived = await useCase.execute(currentStudent.id, 'ARCHIVED', superAdmin, {
      acknowledgeOutstandingBalance: true,
    });
    expect(stillArchived.archivedAt).toBe(existingArchivedAt);

    // Clears archivedAt when unarchiving back to COC_READY
    const restored = await useCase.execute(currentStudent.id, 'COC_READY', superAdmin, {
      acknowledgeOutstandingBalance: true,
    });
    expect(restored.archivedAt).toBeNull();
  });
});
