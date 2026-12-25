import { describe, expect, it, vi } from 'vitest';
import { UpdateStudentDetailsUseCase } from '@/application/use-cases/students/UpdateStudentDetailsUseCase';
import type { Student, User } from '@/domain/entities';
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

const actor: User = {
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

const baseStudent: Student = {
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
  createdBy: actor.id,
  createdByName: actor.fullName,
  totalFee: '50000.00',
  remainingBalance: '50000.00',
  verifiedPaidAmount: '0.00',
  pendingPaidAmount: '0.00',
  isOverpaid: false,
  overpaidAmount: '0.00',
  createdAt: '2026-12-01T06:00:00.000Z',
  updatedAt: '2026-12-01T06:00:00.000Z',
};

describe('UpdateStudentDetailsUseCase name and gender updates', () => {
  it('updates name and gender, syncs payments.studentName, and audits changes', async () => {
    const updateMock = vi.fn(async (_id: string, patch: Partial<Student>) => ({
      ...baseStudent,
      ...patch,
    }));
    const updateStudentNameByStudentId = vi.fn(async () => undefined);
    const appendAudit = vi.fn(async () => ({}));

    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          studentRepo: {
            findByIdOrCode: vi.fn(async () => baseStudent),
            update: updateMock,
          } as unknown as IStudentRepository,
          paymentRepo: {
            updateStudentNameByStudentId,
            findByStudentId: vi.fn(async () => []),
          } as unknown as IPaymentRepository,
          auditLogRepo: { append: appendAudit } as unknown as IAuditLogRepository,
          userRepo: {} as IUserRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const updated = await new UpdateStudentDetailsUseCase(txManager).execute(
      baseStudent.id,
      {
        firstName: 'Selam',
        middleName: 'Bekele',
        lastName: 'Alemu',
        gender: 'Female',
      },
      actor,
    );

    expect(updated.firstName).toBe('Selam');
    expect(updated.middleName).toBe('Bekele');
    expect(updated.lastName).toBe('Alemu');
    expect(updated.gender).toBe('Female');
    expect(updateStudentNameByStudentId).toHaveBeenCalledWith(baseStudent.id, 'Selam Bekele Alemu');
    expect(appendAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'UPDATE_STUDENT',
        payload: expect.objectContaining({
          changes: {
            firstName: { before: 'Abebe', after: 'Selam' },
            middleName: { before: 'Kebede', after: 'Bekele' },
            lastName: { before: 'Tesfaye', after: 'Alemu' },
            gender: { before: 'Male', after: 'Female' },
          },
        }),
      }),
    );
  });

  it('rejects too-short names and empty gender', async () => {
    const txManager: ITransactionManager = {
      runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
        fn({
          studentRepo: {
            findByIdOrCode: vi.fn(async () => baseStudent),
          } as unknown as IStudentRepository,
          paymentRepo: {} as IPaymentRepository,
          auditLogRepo: {} as IAuditLogRepository,
          userRepo: {} as IUserRepository,
          sequenceRepo: {} as ISequenceRepository,
        }),
    };

    const useCase = new UpdateStudentDetailsUseCase(txManager);
    await expect(useCase.execute(baseStudent.id, { firstName: 'A' }, actor)).rejects.toThrow(
      ValidationError,
    );
    await expect(useCase.execute(baseStudent.id, { gender: '   ' }, actor)).rejects.toThrow(
      ValidationError,
    );
  });
});
