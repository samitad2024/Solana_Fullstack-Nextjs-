import { describe, expect, it, vi } from 'vitest';
import { VerifyPaymentUseCase } from '@/application/use-cases/payments/VerifyPaymentUseCase';
import { RegisterStudentUseCase } from '@/application/use-cases/students/RegisterStudentUseCase';
import { registerStudentSchema } from '@/application/schemas';
import type { Payment, Student, User } from '@/domain/entities';
import { ValidationError } from '@/domain/errors/DomainError';
import type {
  IAuditLogRepository,
  IPaymentRepository,
  ISequenceRepository,
  IStudentRepository,
  ITransactionManager,
  IUserRepository,
  TransactionContext,
} from '@/domain/ports';
import { todayInAddis } from '@/lib/format/date';

const superAdmin: User = {
  id: '00000000-0000-4000-8000-000000000001',
  username: 'admin',
  email: 'admin@solana.local',
  fullName: 'Super Admin',
  role: 'SUPER_ADMIN',
  isActive: true,
  mustChangePassword: false,
  lastLoginAt: null,
  failedLoginCount: 0,
  lockedUntil: null,
  createdByUserId: null,
  deactivatedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const student: Student = {
  id: '11111111-1111-4111-8111-111111111111',
  studentId: 'SOL-2026-00001',
  firstName: 'Abebe',
  middleName: 'Kebede',
  lastName: 'Tesfaye',
  gender: 'Male',
  phone: '+251911000000',
  alternativePhone: null,
  emergencyContact: null,
  emergencyPhone: null,
  program: 'Operator',
  machineryCategory: 'Excavator',
  licenseType: 'Level 3',
  status: 'ACTIVE',
  registeredAt: '2026-12-01T06:00:00.000Z',
  cocTransitionAt: null,
  archivedAt: null,
  createdBy: superAdmin.id,
  createdByName: superAdmin.fullName,
  totalFee: '50000.00',
  remainingBalance: '50000.00',
  verifiedPaidAmount: '0.00',
  pendingPaidAmount: '15000.00',
  isOverpaid: false,
  overpaidAmount: '0.00',
  createdAt: '2026-12-01T06:00:00.000Z',
  updatedAt: '2026-12-01T06:00:00.000Z',
};

const pendingPayment: Payment = {
  id: '22222222-2222-4222-8222-222222222222',
  paymentId: 'SOL-PAY-2026-000001',
  studentId: student.id,
  studentName: 'Abebe Kebede Tesfaye',
  studentCode: student.studentId,
  machineryCategory: 'Excavator',
  paymentCategory: 'FIRST_ROUND',
  paidAmount: '15000.00',
  remainingBalance: '35000.00',
  payerName: 'Abebe',
  paidAccount: '0911000000',
  paymentMethod: 'TELEBIRR',
  transactionNumber: null,
  receiptNumber: 'SOL-REC-2026-000001',
  paymentDate: '2026-12-20',
  verificationStatus: 'PENDING',
  rejectionReason: null,
  recordedBy: superAdmin.id,
  recordedByName: superAdmin.fullName,
  verifiedBy: null,
  verifiedByName: null,
  verifiedAt: null,
  studentStatus: 'ACTIVE',
  studentStatusAtDeletion: null,
  studentSnapshot: null,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  proofs: [],
};

describe('Financial consistency guards', () => {
  it('VerifyPaymentUseCase locks the student row before verifying and recomputing balance', async () => {
    const order: string[] = [];
    const lockById = vi.fn(async (id: string) => {
      order.push(`lock:${id}`);
    });
    const verifyIfPending = vi.fn(async () => {
      order.push('verify');
      return { ...pendingPayment, verificationStatus: 'VERIFIED' as const };
    });
    const findByStudentId = vi.fn(async () => {
      order.push('sumPayments');
      return [{ ...pendingPayment, verificationStatus: 'VERIFIED' as const }];
    });
    const updateStudent = vi.fn(async () => {
      order.push('updateStudent');
      return { ...student, remainingBalance: '35000.00' };
    });

    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          studentRepo: {
            lockById,
            findByIdOrCode: vi.fn(async () => student),
            update: updateStudent,
          } as unknown as IStudentRepository,
          paymentRepo: {
            findByIdOrCode: vi.fn(async () => pendingPayment),
            verifyIfPending,
            findByStudentId,
            updateRemainingBalance: vi.fn(async () => undefined),
          } as unknown as IPaymentRepository,
          auditLogRepo: { append: vi.fn(async () => ({})) } as unknown as IAuditLogRepository,
          userRepo: {} as IUserRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const result = await new VerifyPaymentUseCase(txManager).execute(pendingPayment.id, superAdmin);
    expect(lockById).toHaveBeenCalledWith(student.id);
    expect(order).toEqual([`lock:${student.id}`, 'verify', 'sumPayments', 'updateStudent']);
    expect(result.remainingBalance).toBe('35000.00');
  });

  it('RegisterStudentUseCase rejects invalid, future, or past initialPayment.paymentDate', async () => {
    const runInTransaction = vi.fn();
    const txManager: ITransactionManager = { runInTransaction };
    const useCase = new RegisterStudentUseCase(txManager);

    const today = todayInAddis();
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    const yesterday = d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() + 2);
    const tomorrow = d.toISOString().slice(0, 10);

    const baseInput = {
      firstName: 'Abebe',
      middleName: 'Kebede',
      lastName: 'Tesfaye',
      gender: 'Male',
      phone: '+251911000000',
      program: 'Operator',
      machineryCategory: 'Excavator',
      licenseType: 'Level 3',
      totalFee: '50000',
    };

    for (const badDate of ['25-12-2026', yesterday, tomorrow]) {
      await expect(
        useCase.execute(
          {
            ...baseInput,
            initialPayment: {
              paidAmount: '10000',
              payerName: 'Abebe',
              paidAccount: '0911000000',
              paymentMethod: 'TELEBIRR',
              paymentDate: badDate,
            },
          },
          superAdmin,
        ),
      ).rejects.toThrow(ValidationError);
    }

    expect(runInTransaction).not.toHaveBeenCalled();
  });

  it('registerStudentSchema allows omitted, empty, or custom machineryCategory', () => {
    const base = {
      firstName: 'Abebe',
      middleName: 'Kebede',
      lastName: 'Tesfaye',
      gender: 'Male',
      phone: '0911000000',
      totalFee: '50000',
    };
    expect(registerStudentSchema.parse(base).machineryCategory).toBe('');
    expect(
      registerStudentSchema.parse({ ...base, machineryCategory: '' }).machineryCategory,
    ).toBe('');
    expect(
      registerStudentSchema.parse({ ...base, machineryCategory: 'Roller Compactor' })
        .machineryCategory,
    ).toBe('Roller Compactor');
  });
});
