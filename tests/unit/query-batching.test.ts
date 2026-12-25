import { describe, expect, it, vi } from 'vitest';
import { GetPaymentsUseCase } from '@/application/use-cases/payments/GetPaymentsUseCase';
import { GetCOCReadyReportUseCase } from '@/application/use-cases/reporting/GetCOCReadyReportUseCase';
import { GetStudentsUseCase } from '@/application/use-cases/students/GetStudentsUseCase';
import { enrichStudentWithLedger, type Payment, type Student, type User } from '@/domain/entities';
import type {
  IPaymentRepository,
  ISequenceRepository,
  IStudentRepository,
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

function makeStudent(id: string, code: string, overrides: Partial<Student> = {}): Student {
  return {
    id,
    studentId: code,
    firstName: 'Abebe',
    middleName: 'Kebede',
    lastName: 'Tesfaye',
    gender: 'Male',
    phone: '0911000000',
    alternativePhone: null,
    emergencyContact: null,
    emergencyPhone: null,
    program: 'Heavy Machinery',
    machineryCategory: 'Excavator',
    licenseType: 'Operator',
    status: 'ACTIVE',
    registeredAt: '2026-12-01T00:00:00.000Z',
    cocTransitionAt: null,
    archivedAt: null,
    createdBy: superAdmin.id,
    createdByName: superAdmin.fullName,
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

function makePayment(id: string, studentId: string, overrides: Partial<Payment> = {}): Payment {
  return {
    id,
    paymentId: `SOL-PAY-2026-${id}`,
    studentId,
    studentName: 'Abebe Kebede Tesfaye',
    studentCode: 'SOL-2026-00001',
    machineryCategory: 'Excavator',
    paymentCategory: 'FIRST_ROUND',
    paidAmount: '15000.00',
    remainingBalance: '35000.00',
    payerName: 'Abebe',
    paidAccount: '0911000000',
    paymentMethod: 'TELEBIRR',
    transactionNumber: null,
    receiptNumber: `SOL-REC-2026-${id}`,
    paymentDate: '2026-12-05',
    verificationStatus: 'VERIFIED',
    rejectionReason: null,
    recordedBy: superAdmin.id,
    recordedByName: superAdmin.fullName,
    verifiedBy: superAdmin.id,
    verifiedByName: superAdmin.fullName,
    verifiedAt: '2026-12-05T10:00:00.000Z',
    studentStatus: 'ACTIVE',
    studentStatusAtDeletion: null,
    studentSnapshot: null,
    createdAt: '2026-12-05T09:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    proofs: [],
    ...overrides,
  };
}

describe('Batched Query Fast Paths', () => {
  it('GetStudentsUseCase.execute uses a single ledger summary query when includePayments=false', async () => {
    const s1 = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00001');
    const s2 = makeStudent('22222222-2222-4222-8222-222222222222', 'SOL-2026-00002');
    const getLedgerSummariesByStudentIds = vi.fn(
      async () =>
        new Map([
          [
            s1.id,
            {
              verifiedPaidAmount: '20000.00',
              pendingPaidAmount: '5000.00',
              rejectedPaymentCount: 2,
            },
          ],
        ]),
    );
    const findByStudentId = vi.fn();

    const useCase = new GetStudentsUseCase(
      {
        findManyPaginated: vi.fn(async () => ({
          data: [s1, s2],
          page: 1,
          pageSize: 25,
          total: 2,
          totalPages: 1,
        })),
      } as unknown as IStudentRepository,
      {
        getLedgerSummariesByStudentIds,
        findByStudentId,
      } as unknown as IPaymentRepository,
      {} as ISequenceRepository,
    );

    const res = await useCase.execute({ page: 1, pageSize: 25 }, { includePayments: false });
    expect(getLedgerSummariesByStudentIds).toHaveBeenCalledTimes(1);
    expect(getLedgerSummariesByStudentIds).toHaveBeenCalledWith([s1.id, s2.id]);
    expect(findByStudentId).not.toHaveBeenCalled();
    expect(res.data[0]?.verifiedPaidAmount).toBe('20000.00');
    expect(res.data[0]?.pendingPaidAmount).toBe('5000.00');
    expect(res.data[0]?.rejectedPaymentCount).toBe(2);
    expect(res.data[0]?.remainingBalance).toBe('30000.00');
    expect(res.data[0]?.payments).toBeUndefined();
    expect(res.data[1]?.remainingBalance).toBe('50000.00');
  });

  it('GetStudentsUseCase.execute batches full payments via findByStudentIds by default', async () => {
    const s1 = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00001');
    const s2 = makeStudent('22222222-2222-4222-8222-222222222222', 'SOL-2026-00002');
    const p1 = makePayment('000001', s1.id, { paidAmount: '15000.00', verificationStatus: 'VERIFIED' });
    const p2 = makePayment('000002', s1.id, { paidAmount: '5000.00', verificationStatus: 'PENDING' });
    const findByStudentIds = vi.fn(async () => [p1, p2]);
    const findByStudentId = vi.fn();

    const useCase = new GetStudentsUseCase(
      {
        findManyPaginated: vi.fn(async () => ({
          data: [s1, s2],
          page: 1,
          pageSize: 25,
          total: 2,
          totalPages: 1,
        })),
      } as unknown as IStudentRepository,
      {
        findByStudentIds,
        findByStudentId,
      } as unknown as IPaymentRepository,
      {} as ISequenceRepository,
    );

    const res = await useCase.execute({ page: 1, pageSize: 25 });
    expect(findByStudentIds).toHaveBeenCalledTimes(1);
    expect(findByStudentId).not.toHaveBeenCalled();
    expect(res.data[0]?.payments).toHaveLength(2);
    expect(res.data[0]?.verifiedPaidAmount).toBe('15000.00');
    expect(res.data[0]?.pendingPaidAmount).toBe('5000.00');
    expect(res.data[0]?.remainingBalance).toBe('35000.00');
    expect(res.data[1]?.payments).toHaveLength(0);
  });

  it('GetStudentsUseCase.getById fetches student and payments concurrently for UUIDs', async () => {
    const uuid = '11111111-1111-4111-8111-111111111111';
    let bothStarted = false;
    let studentStarted = false;
    let paymentsStarted = false;

    const useCase = new GetStudentsUseCase(
      {
        findByIdOrCode: vi.fn(async () => {
          studentStarted = true;
          await Promise.resolve();
          bothStarted = studentStarted && paymentsStarted;
          return makeStudent(uuid, 'SOL-2026-00001');
        }),
      } as unknown as IStudentRepository,
      {
        findByStudentId: vi.fn(async () => {
          paymentsStarted = true;
          await Promise.resolve();
          bothStarted = studentStarted && paymentsStarted;
          return [makePayment('000001', uuid, { paidAmount: '10000.00' })];
        }),
      } as unknown as IPaymentRepository,
      {} as ISequenceRepository,
    );

    const student = await useCase.getById(uuid);
    expect(bothStarted).toBe(true);
    expect(student?.verifiedPaidAmount).toBe('10000.00');
    expect(student?.remainingBalance).toBe('40000.00');
  });

  it('GetCOCReadyReportUseCase uses findAllByStatus and batched ledger summaries', async () => {
    const s1 = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00001', {
      status: 'COC_READY',
      cocTransitionAt: '2026-12-10T00:00:00.000Z',
    });
    const findAllByStatus = vi.fn(async () => [s1]);
    const getLedgerSummariesByStudentIds = vi.fn(
      async () => new Map([[s1.id, { verifiedPaidAmount: '50000.00', pendingPaidAmount: '0.00' }]]),
    );

    const useCase = new GetCOCReadyReportUseCase(
      { findAllByStatus } as unknown as IStudentRepository,
      { getLedgerSummariesByStudentIds } as unknown as IPaymentRepository,
    );

    const result = await useCase.execute({ category: 'Excavator' });
    expect(findAllByStatus).toHaveBeenCalledWith('COC_READY', 'Excavator');
    expect(getLedgerSummariesByStudentIds).toHaveBeenCalledWith([s1.id]);
    expect(result[0]?.remainingBalance).toBe('0.00');
  });

  it('GetPaymentsUseCase.getAllForReport prefers single-query findAllForReport', async () => {
    const p1 = makePayment('000001', '11111111-1111-4111-8111-111111111111');
    const findAllForReport = vi.fn(async () => [p1]);
    const findManyPaginated = vi.fn();

    const useCase = new GetPaymentsUseCase({
      findAllForReport,
      findManyPaginated,
    } as unknown as IPaymentRepository);

    const result = await useCase.getAllForReport({ studentScope: 'current' }, superAdmin);
    expect(findAllForReport).toHaveBeenCalledWith({ studentScope: 'current' });
    expect(findManyPaginated).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });

  it('enrichStudentWithLedger clears rejectedPaymentCount once a subsequent payment is verified', () => {
    const stu = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00001');

    // Rejected with only a pending resubmission -> still flagged
    const pendingResubmission = enrichStudentWithLedger(stu, [
      makePayment('000001', stu.id, {
        verificationStatus: 'REJECTED',
        verifiedAt: '2026-12-10T10:00:00.000Z',
      }),
      makePayment('000002', stu.id, {
        verificationStatus: 'PENDING',
        verifiedAt: null,
      }),
    ]);
    expect(pendingResubmission.rejectedPaymentCount).toBe(1);

    // Rejected earlier, then resubmitted and verified later -> cleared
    const resolved = enrichStudentWithLedger(stu, [
      makePayment('000001', stu.id, {
        verificationStatus: 'REJECTED',
        verifiedAt: '2026-12-10T10:00:00.000Z',
      }),
      makePayment('000002', stu.id, {
        verificationStatus: 'VERIFIED',
        verifiedAt: '2026-12-10T12:00:00.000Z',
      }),
    ]);
    expect(resolved.rejectedPaymentCount).toBe(0);

    // Verified earlier, then a newer payment was rejected -> flagged again
    const newRejection = enrichStudentWithLedger(stu, [
      makePayment('000001', stu.id, {
        verificationStatus: 'VERIFIED',
        verifiedAt: '2026-12-09T10:00:00.000Z',
      }),
      makePayment('000002', stu.id, {
        verificationStatus: 'REJECTED',
        verifiedAt: '2026-12-10T10:00:00.000Z',
      }),
    ]);
    expect(newRejection.rejectedPaymentCount).toBe(1);
  });
});
