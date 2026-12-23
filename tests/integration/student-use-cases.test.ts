import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  PurgeCompletedCOCStudentsUseCase,
  RecordPaymentUseCase,
  RegisterStudentUseCase,
  UpdateStudentDetailsUseCase,
  UpdateStudentStatusUseCase,
  VerifyPaymentUseCase,
} from '@/application';
import {
  AuthorizationError,
  ConflictError,
  InvalidStateError,
  NotFoundError,
  ValidationError,
} from '@/domain/errors/DomainError';
import { PrismaTransactionManager } from '@/infrastructure/prisma/TransactionManager';
import { prisma, truncateAllTables } from '../helpers/db';
import { seedTestActors, type TestActors } from '../helpers/factories';

describe('§4 Student Use Cases Integration', () => {
  const txManager = new PrismaTransactionManager(prisma);
  const registerStudent = new RegisterStudentUseCase(txManager);
  const updateDetails = new UpdateStudentDetailsUseCase(txManager);
  const updateStatus = new UpdateStudentStatusUseCase(txManager);
  const purgeStudents = new PurgeCompletedCOCStudentsUseCase(txManager);
  const recordPayment = new RecordPaymentUseCase(txManager);
  const verifyPayment = new VerifyPaymentUseCase(txManager);

  let actors: TestActors;

  beforeEach(async () => {
    await truncateAllTables();
    actors = await seedTestActors();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('BE-4-01..07: registers trainee and validates required fields', async () => {
    const res = await registerStudent.execute(
      {
        firstName: '  Abebe  ',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'Heavy Machinery',
        machineryCategory: 'Excavator',
        licenseType: 'Level 3',
        totalFee: '50000',
      },
      actors.subAdminA,
    );

    expect(res.student.studentId).toMatch(/^SOL-\d{4}-\d{5}$/);
    expect(res.student.firstName).toBe('Abebe');
    expect(res.student.status).toBe('ACTIVE');
    expect(res.student.cocTransitionAt).toBeNull();
    expect(res.student.remainingBalance).toBe('50000.00');
    expect(res.student.verifiedPaidAmount).toBe('0.00');
    expect(res.student.alternativePhone).toBeNull();

    await expect(
      registerStudent.execute(
        {
          firstName: 'A',
          middleName: 'B',
          lastName: 'C',
          gender: 'Male',
          phone: '+251912345678',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 1000,
        },
        actors.subAdminInactive,
      ),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      registerStudent.execute(
        {
          firstName: 'Abebe',
          middleName: '',
          lastName: 'Tadesse',
          gender: 'Male',
          phone: '+251912345678',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 1000,
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(
      'Validation Error: Student first name, middle name, and last name are all mandatory.',
    );

    await expect(
      registerStudent.execute(
        {
          firstName: 'Abebe',
          middleName: 'Kebede',
          lastName: 'Tadesse',
          gender: 'Male',
          phone: '0912',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 1000,
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(
      'Validation Error: A valid Ethiopian phone number (e.g. +251 9... or 09...) is required.',
    );

    await expect(
      registerStudent.execute(
        {
          firstName: 'Abebe',
          middleName: 'Kebede',
          lastName: 'Tadesse',
          gender: 'Male',
          phone: '+251912345678',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 0,
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow('Validation Error: Total training course fee must be greater than 0 ETB.');
  });

  it('BE-4-08..17: initial payment validation and atomic rollback on duplicate tx', async () => {
    const first = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'P',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: 50000,
        initialPayment: {
          paidAmount: 20000,
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'TELEBIRR',
          transactionNumber: 'TX123',
        },
      },
      actors.subAdminA,
    );

    expect(first.student.remainingBalance).toBe('50000.00');
    expect(first.student.pendingPaidAmount).toBe('20000.00');
    expect(first.payment?.paymentCategory).toBe('FIRST_ROUND');
    expect(first.payment?.verificationStatus).toBe('PENDING');

    const seqBefore = await prisma.sequence.findMany();

    // Exceeds course fee
    await expect(
      registerStudent.execute(
        {
          firstName: 'Bekele',
          middleName: 'Chala',
          lastName: 'Desta',
          gender: 'Male',
          phone: '+251912345678',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 50000,
          initialPayment: {
            paidAmount: 60000,
            payerName: 'B',
            paidAccount: '0912345678',
            paymentMethod: 'CASH',
            transactionNumber: 'TX-OVER',
          },
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(
      'Validation Error: Initial payment (60,000 ETB) cannot exceed the course fee (50,000 ETB).',
    );

    // Duplicate transaction number must not consume sequence or write student
    await expect(
      registerStudent.execute(
        {
          firstName: 'Dawit',
          middleName: 'Bekele',
          lastName: 'Mekonnen',
          gender: 'Male',
          phone: '+251912345679',
          program: 'P',
          machineryCategory: 'Excavator',
          licenseType: 'L3',
          totalFee: 50000,
          initialPayment: {
            paidAmount: 10000,
            payerName: 'Dawit',
            paidAccount: '0912345679',
            paymentMethod: 'CASH',
            transactionNumber: 'TX123',
          },
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(ConflictError);

    const seqAfter = await prisma.sequence.findMany();
    expect(seqAfter).toEqual(seqBefore);
    expect(await prisma.student.count()).toBe(1);

    // Optional transaction number on initial payment (stored as null, allows multiple)
    const noTx = await registerStudent.execute(
      {
        firstName: 'Chala',
        middleName: 'Desta',
        lastName: 'Bekele',
        gender: 'Male',
        phone: '+251912345670',
        program: '',
        machineryCategory: 'Excavator',
        licenseType: '',
        totalFee: 45000,
        initialPayment: {
          paidAmount: 15000,
          payerName: 'Chala',
          paidAccount: '0912345670',
          paymentMethod: 'CASH',
          transactionNumber: null,
        },
      },
      actors.subAdminA,
    );
    expect(noTx.payment?.transactionNumber).toBeNull();
  });

  it('BE-4-30..38: UpdateStudentDetailsUseCase syncs machineryCategory and audits before/after', async () => {
    const reg = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: 50000,
        initialPayment: {
          paidAmount: 10000,
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'CASH',
          transactionNumber: 'TX-UPD-1',
        },
      },
      actors.subAdminA,
    );

    const updated = await updateDetails.execute(
      reg.student.studentId,
      {
        phone: '+251987654321',
        alternativePhone: '',
        emergencyContact: 'Selam',
        emergencyPhone: '+251911000000',
        program: 'Advanced Machinery',
        machineryCategory: 'Bulldozer',
        licenseType: 'Level 4',
      },
      actors.subAdminA,
    );

    expect(updated.phone).toBe('+251987654321');
    expect(updated.alternativePhone).toBeNull();
    expect(updated.emergencyContact).toBe('Selam');
    expect(updated.emergencyPhone).toBe('+251911000000');
    expect(updated.program).toBe('Advanced Machinery');
    expect(updated.licenseType).toBe('Level 4');
    expect(updated.machineryCategory).toBe('Bulldozer');
    expect(updated.payments?.[0]?.machineryCategory).toBe('Bulldozer');

    await expect(
      updateDetails.execute('nonexistent', { phone: '+251911111111' }, actors.subAdminA),
    ).rejects.toThrow(NotFoundError);
    await expect(
      updateDetails.execute(reg.student.id, { phone: '0912' }, actors.subAdminA),
    ).rejects.toThrow(ValidationError);
  });

  it('BE-4-40..50: UpdateStudentStatusUseCase enforces SuperAdmin and balance guard', async () => {
    const reg = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: 10000,
      },
      actors.subAdminA,
    );

    await expect(
      updateStatus.execute(reg.student.id, 'COC_READY', actors.subAdminA),
    ).rejects.toThrow('Access Denied: Only Super Admin can change student lifecycle status.');

    await expect(
      updateStatus.execute(reg.student.id, 'COC_READY', actors.superAdmin),
    ).rejects.toThrow(InvalidStateError);

    const cocWithAck = await updateStatus.execute(
      reg.student.id,
      'COC_READY',
      actors.superAdmin,
      { acknowledgeOutstandingBalance: true },
    );
    expect(cocWithAck.status).toBe('COC_READY');
    expect(cocWithAck.cocTransitionAt).not.toBeNull();

    const reverted = await updateStatus.execute(reg.student.id, 'ACTIVE', actors.superAdmin);
    expect(reverted.status).toBe('ACTIVE');
    expect(reverted.cocTransitionAt).toBeNull();
  });

  it('BE-4-60..71: PurgeCompletedCOCStudentsUseCase retains payments with snapshot', async () => {
    const reg = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: 10000,
      },
      actors.subAdminA,
    );

    const pay = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: 10000,
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CASH',
        transactionNumber: 'TX-PURGE-1',
      },
      actors.subAdminA,
    );
    await verifyPayment.execute(pay.id, actors.superAdmin);

    // Active student cannot be purged
    await expect(purgeStudents.execute([reg.student.id], actors.superAdmin)).rejects.toThrow(
      InvalidStateError,
    );

    await updateStatus.execute(reg.student.id, 'COC_READY', actors.superAdmin);

    await expect(purgeStudents.execute([reg.student.id], actors.subAdminA)).rejects.toThrow(
      'Access Denied: Only Super Admin can purge completed COC student records.',
    );

    const purgedCount = await purgeStudents.execute([reg.student.studentId], actors.superAdmin);
    expect(purgedCount).toBe(1);
    expect(await prisma.student.count()).toBe(0);

    const retained = await prisma.payment.findUnique({ where: { id: pay.id } });
    expect(retained).not.toBeNull();
    expect(retained?.studentId).toBeNull();
    expect(retained?.studentStatusAtDeletion).toBe('COC_COMPLETED');
    expect(retained?.studentSnapshot).toMatchObject({
      studentCode: reg.student.studentId,
      fullName: 'Abebe Kebede Tadesse',
      machineryCategory: 'Excavator',
    });
  });
});

