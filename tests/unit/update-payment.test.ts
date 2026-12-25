import { describe, expect, it, vi } from 'vitest';
import { UpdatePaymentUseCase } from '@/application/use-cases/payments/UpdatePaymentUseCase';
import type { Payment, Student, User } from '@/domain/entities';
import {
  AuthorizationError,
  ConflictError,
  InvalidStateError,
  ValidationError,
} from '@/domain/errors/DomainError';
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

const subAdmin: User = {
  ...superAdmin,
  id: '00000000-0000-4000-8000-000000000002',
  username: 'sub1',
  email: 'sub1@solana.local',
  fullName: 'Sub Admin 1',
  role: 'SUB_ADMIN',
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
  remainingBalance: '40000.00',
  verifiedPaidAmount: '10000.00',
  pendingPaidAmount: '15000.00',
  isOverpaid: false,
  overpaidAmount: '0.00',
  createdAt: '2026-12-01T06:00:00.000Z',
  updatedAt: '2026-12-01T06:00:00.000Z',
};

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: '22222222-2222-4222-8222-222222222222',
    paymentId: 'SOL-PAY-2026-000002',
    studentId: student.id,
    studentName: 'Abebe Kebede Tesfaye',
    studentCode: student.studentId,
    machineryCategory: 'Excavator',
    paymentCategory: 'SECOND_ROUND',
    paidAmount: '15000.00',
    remainingBalance: '25000.00',
    payerName: 'Abebe',
    paidAccount: '0911000000',
    paymentMethod: 'TELEBIRR',
    transactionNumber: 'TX-OLD-1',
    receiptNumber: 'SOL-REC-2026-000002',
    paymentDate: '2026-12-10',
    verificationStatus: 'PENDING',
    rejectionReason: null,
    recordedBy: subAdmin.id,
    recordedByName: subAdmin.fullName,
    verifiedBy: null,
    verifiedByName: null,
    verifiedAt: null,
    studentStatus: 'ACTIVE',
    studentStatusAtDeletion: null,
    studentSnapshot: null,
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    proofs: [],
    ...overrides,
  };
}

function makeTxManager(overrides: Partial<{
  payment: Payment;
  latestPayment: Payment;
  student: Student | null;
  studentPayments: Payment[];
  existingTx: Payment | null;
  updateIfPendingResult: Payment | null | 'default';
}> = {}) {
  const payment = overrides.payment ?? makePayment();
  let callCount = 0;
  const updateIfPending = vi.fn(async (_id: string, input: Record<string, unknown>) => {
    if (overrides.updateIfPendingResult === null) return null;
    return {
      ...payment,
      ...input,
      paymentDate:
        input['paymentDate'] instanceof Date
          ? input['paymentDate'].toISOString().slice(0, 10)
          : payment.paymentDate,
    } as Payment;
  });
  const appendAudit = vi.fn(async () => ({}));

  const txManager: ITransactionManager = {
    runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
      fn({
        paymentRepo: {
          findByIdOrCode: vi.fn(async () => {
            callCount += 1;
            if (callCount > 1 && overrides.latestPayment) return overrides.latestPayment;
            return payment;
          }),
          findByStudentId: vi.fn(async () => overrides.studentPayments ?? [
            makePayment({
              id: 'verified-1',
              paidAmount: '10000.00',
              verificationStatus: 'VERIFIED',
            }),
            payment,
          ]),
          findByTransactionNumber: vi.fn(async () => overrides.existingTx ?? null),
          updateIfPending,
        } as unknown as IPaymentRepository,
        studentRepo: {
          findByIdOrCode: vi.fn(async () =>
            overrides.student !== undefined ? overrides.student : student,
          ),
        } as unknown as IStudentRepository,
        auditLogRepo: { append: appendAudit } as unknown as IAuditLogRepository,
        userRepo: {} as IUserRepository,
        sequenceRepo: {} as ISequenceRepository,
      }),
  };

  return { txManager, updateIfPending, appendAudit };
}

describe('UpdatePaymentUseCase', () => {
  it('updates a pending payment, recalculates projected remaining balance, and logs diff', async () => {
    const { txManager, updateIfPending, appendAudit } = makeTxManager();
    const useCase = new UpdatePaymentUseCase(txManager);

    const updated = await useCase.execute(
      '22222222-2222-4222-8222-222222222222',
      {
        paidAmount: '20000',
        payerName: 'Abebe K.',
        transactionNumber: 'TX-NEW-2',
        paymentDate: '2026-12-12',
      },
      subAdmin,
    );

    expect(updateIfPending).toHaveBeenCalledWith(
      '22222222-2222-4222-8222-222222222222',
      expect.objectContaining({
        paidAmount: '20000.00',
        remainingBalance: '20000.00', // 50000 total - 10000 verified - 20000 pending
        payerName: 'Abebe K.',
        transactionNumber: 'TX-NEW-2',
      }),
    );
    expect(updated.paidAmount).toBe('20000.00');
    expect(updated.remainingBalance).toBe('20000.00');
    expect(appendAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'UPDATE_PAYMENT',
        payload: expect.objectContaining({
          before: {
            paidAmount: '15000.00',
            payerName: 'Abebe',
            transactionNumber: 'TX-OLD-1',
            paymentDate: '2026-12-10',
          },
          after: {
            paidAmount: '20000.00',
            payerName: 'Abebe K.',
            transactionNumber: 'TX-NEW-2',
            paymentDate: '2026-12-12',
          },
        }),
      }),
    );
  });

  it('skips DB update and audit log when nothing changed', async () => {
    const { txManager, updateIfPending, appendAudit } = makeTxManager();
    const useCase = new UpdatePaymentUseCase(txManager);

    const res = await useCase.execute(
      '22222222-2222-4222-8222-222222222222',
      {
        paidAmount: '15000.00',
        payerName: 'Abebe',
        transactionNumber: 'TX-OLD-1',
      },
      subAdmin,
    );

    expect(res.paidAmount).toBe('15000.00');
    expect(updateIfPending).not.toHaveBeenCalled();
    expect(appendAudit).not.toHaveBeenCalled();
  });

  it('blocks editing verified or rejected payments', async () => {
    const verified = makeTxManager({
      payment: makePayment({ verificationStatus: 'VERIFIED' }),
    });
    await expect(
      new UpdatePaymentUseCase(verified.txManager).execute(
        '22222222-2222-4222-8222-222222222222',
        { paidAmount: '16000' },
        superAdmin,
      ),
    ).rejects.toThrow(InvalidStateError);

    const rejected = makeTxManager({
      payment: makePayment({ verificationStatus: 'REJECTED' }),
    });
    await expect(
      new UpdatePaymentUseCase(rejected.txManager).execute(
        '22222222-2222-4222-8222-222222222222',
        { paidAmount: '16000' },
        superAdmin,
      ),
    ).rejects.toThrow(InvalidStateError);
  });

  it('prevents sub-admins from editing payments recorded by someone else', async () => {
    const { txManager } = makeTxManager({
      payment: makePayment({ recordedBy: superAdmin.id }),
    });

    await expect(
      new UpdatePaymentUseCase(txManager).execute(
        '22222222-2222-4222-8222-222222222222',
        { paidAmount: '16000' },
        subAdmin,
      ),
    ).rejects.toThrow(AuthorizationError);
  });

  it('rejects duplicate transaction numbers from other payments', async () => {
    const { txManager } = makeTxManager({
      existingTx: makePayment({ id: '99999999-9999-4999-8999-999999999999', transactionNumber: 'TX-DUP' }),
    });

    await expect(
      new UpdatePaymentUseCase(txManager).execute(
        '22222222-2222-4222-8222-222222222222',
        { transactionNumber: 'TX-DUP' },
        superAdmin,
      ),
    ).rejects.toThrow(ConflictError);
  });

  it('rejects dates preceding student registration or in the future', async () => {
    const { txManager } = makeTxManager();
    const useCase = new UpdatePaymentUseCase(txManager);

    await expect(
      useCase.execute(
        '22222222-2222-4222-8222-222222222222',
        { paymentDate: '2026-11-30' },
        superAdmin,
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      useCase.execute(
        '22222222-2222-4222-8222-222222222222',
        { paymentDate: '2099-01-01' },
        superAdmin,
      ),
    ).rejects.toThrow(ValidationError);
  });

  it('handles concurrent verify race cleanly when updateIfPending affects 0 rows', async () => {
    const { txManager, appendAudit } = makeTxManager({
      updateIfPendingResult: null,
      latestPayment: makePayment({ verificationStatus: 'VERIFIED' }),
    });

    await expect(
      new UpdatePaymentUseCase(txManager).execute(
        '22222222-2222-4222-8222-222222222222',
        { paidAmount: '18000' },
        superAdmin,
      ),
    ).rejects.toThrow(InvalidStateError);
    expect(appendAudit).not.toHaveBeenCalled();
  });
});
