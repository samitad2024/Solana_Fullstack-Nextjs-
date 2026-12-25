import { describe, expect, it, vi } from 'vitest';
import { permanentDeleteStudentsSchema } from '@/application/schemas';
import {
  getPermanentDeleteConfirmationPhrase,
  PermanentDeleteStudentsUseCase,
} from '@/application/use-cases/students/PermanentDeleteStudentsUseCase';
import type { Student, User } from '@/domain/entities';
import {
  AuthorizationError,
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
  username: 'sub',
  email: 'sub@solana.local',
  role: 'SUB_ADMIN',
};

function makeStudent(id: string, code: string, status: Student['status']): Student {
  return {
    id,
    studentId: code,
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
    status,
    registeredAt: '2026-12-01T06:00:00.000Z',
    cocTransitionAt: status === 'COC_READY' || status === 'ARCHIVED' ? '2026-12-10T06:00:00.000Z' : null,
    archivedAt: status === 'ARCHIVED' ? '2026-12-15T06:00:00.000Z' : null,
    createdBy: superAdmin.id,
    createdByName: superAdmin.fullName,
    totalFee: '50000.00',
    remainingBalance: '0.00',
    verifiedPaidAmount: '50000.00',
    pendingPaidAmount: '0.00',
    isOverpaid: false,
    overpaidAmount: '0.00',
    createdAt: '2026-12-01T06:00:00.000Z',
    updatedAt: '2026-12-15T06:00:00.000Z',
  };
}

function makeTxManager(
  targets: Student[],
  summaries: Map<string, { verifiedPaidAmount: string; pendingPaidAmount: string }> = new Map(),
) {
  const detachFromPurgedStudent = vi.fn(async () => 1);
  const deleteMany = vi.fn(async (ids: string[]) => ids.length);
  const appendAudit = vi.fn(async () => ({}));

  const txManager: ITransactionManager = {
    runInTransaction: async <T>(fn: (ctx: TransactionContext) => Promise<T>) =>
      fn({
        studentRepo: {
          findByIdsOrCodes: vi.fn(async () => targets),
          deleteMany,
        } as unknown as IStudentRepository,
        paymentRepo: {
          getLedgerSummariesByStudentIds: vi.fn(async () => summaries),
          detachFromPurgedStudent,
        } as unknown as IPaymentRepository,
        auditLogRepo: { append: appendAudit } as unknown as IAuditLogRepository,
        userRepo: {} as IUserRepository,
        sequenceRepo: {} as ISequenceRepository,
      }),
  };

  return { txManager, detachFromPurgedStudent, deleteMany, appendAudit };
}

describe('PermanentDeleteStudentsUseCase', () => {
  it('deletes a single archived trainee, preserves payments as ARCHIVED, and audits', async () => {
    const s = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00011', 'ARCHIVED');
    const summaries = new Map([[s.id, { verifiedPaidAmount: '50000.00', pendingPaidAmount: '0.00' }]]);
    const { txManager, detachFromPurgedStudent, deleteMany, appendAudit } = makeTxManager([s], summaries);

    const res = await new PermanentDeleteStudentsUseCase(txManager).execute(
      [s.id],
      'DELETE SOL-2026-00011',
      superAdmin,
    );

    expect(res).toEqual({
      deletedCount: 1,
      retainedPaymentsCount: 1,
      studentCodes: ['SOL-2026-00011'],
    });
    expect(detachFromPurgedStudent).toHaveBeenCalledWith(
      s.id,
      expect.objectContaining({ studentCode: 'SOL-2026-00011' }),
      'ARCHIVED',
    );
    expect(deleteMany).toHaveBeenCalledWith([s.id]);
    expect(appendAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actionType: 'PERMANENT_DELETE_STUDENTS',
        entityId: 'SOL-2026-00011',
      }),
    );
  });

  it('bulk deletes mixed ARCHIVED and CANCELLED trainees with DELETE {count} TRAINEES', async () => {
    const s1 = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00011', 'ARCHIVED');
    const s2 = makeStudent('22222222-2222-4222-8222-222222222222', 'SOL-2026-00012', 'CANCELLED');
    const { txManager, detachFromPurgedStudent, deleteMany } = makeTxManager([s1, s2]);

    const phrase = getPermanentDeleteConfirmationPhrase([s1.studentId, s2.studentId]);
    expect(phrase).toBe('DELETE 2 TRAINEES');

    const res = await new PermanentDeleteStudentsUseCase(txManager).execute(
      [s1.id, s2.id],
      phrase,
      superAdmin,
    );

    expect(res.deletedCount).toBe(2);
    expect(res.retainedPaymentsCount).toBe(2);
    expect(detachFromPurgedStudent).toHaveBeenCalledWith(s1.id, expect.any(Object), 'ARCHIVED');
    expect(detachFromPurgedStudent).toHaveBeenCalledWith(s2.id, expect.any(Object), 'CANCELLED');
    expect(deleteMany).toHaveBeenCalledWith([s1.id, s2.id]);
  });

  it('blocks SUB_ADMIN, ACTIVE/COC_READY statuses, wrong phrase, and pending payments', async () => {
    const active = makeStudent('11111111-1111-4111-8111-111111111111', 'SOL-2026-00001', 'ACTIVE');
    const coc = makeStudent('22222222-2222-4222-8222-222222222222', 'SOL-2026-00002', 'COC_READY');
    const archived = makeStudent('33333333-3333-4333-8333-333333333333', 'SOL-2026-00003', 'ARCHIVED');

    await expect(
      new PermanentDeleteStudentsUseCase(makeTxManager([archived]).txManager).execute(
        [archived.id],
        'DELETE SOL-2026-00003',
        subAdmin,
      ),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      new PermanentDeleteStudentsUseCase(makeTxManager([active]).txManager).execute(
        [active.id],
        'DELETE SOL-2026-00001',
        superAdmin,
      ),
    ).rejects.toThrow(InvalidStateError);

    await expect(
      new PermanentDeleteStudentsUseCase(makeTxManager([coc]).txManager).execute(
        [coc.id],
        'DELETE SOL-2026-00002',
        superAdmin,
      ),
    ).rejects.toThrow(InvalidStateError);

    await expect(
      new PermanentDeleteStudentsUseCase(makeTxManager([archived]).txManager).execute(
        [archived.id],
        'DELETE',
        superAdmin,
      ),
    ).rejects.toThrow(ValidationError);

    const pendingSummaries = new Map([
      [archived.id, { verifiedPaidAmount: '10000.00', pendingPaidAmount: '5000.00' }],
    ]);
    await expect(
      new PermanentDeleteStudentsUseCase(
        makeTxManager([archived], pendingSummaries).txManager,
      ).execute([archived.id], 'DELETE SOL-2026-00003', superAdmin),
    ).rejects.toThrow(InvalidStateError);
  });

  it('validates permanentDeleteStudentsSchema requires confirmation and password', () => {
    expect(
      permanentDeleteStudentsSchema.safeParse({
        studentIds: ['11111111-1111-4111-8111-111111111111'],
        confirmation: 'DELETE SOL-2026-00003',
        password: '',
      }).success,
    ).toBe(false);

    expect(
      permanentDeleteStudentsSchema.safeParse({
        studentIds: ['11111111-1111-4111-8111-111111111111'],
        confirmation: 'DELETE SOL-2026-00003',
        password: 'strong-password',
      }).success,
    ).toBe(true);
  });
});
