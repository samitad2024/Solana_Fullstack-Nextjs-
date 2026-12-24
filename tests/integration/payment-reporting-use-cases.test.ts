import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GetAuditLogsUseCase,
  GetCOCReadyReportUseCase,
  GetDashboardAnalyticsUseCase,
  GetPaymentsUseCase,
  GetStudentsUseCase,
  GetSystemStatsUseCase,
  GetUsersUseCase,
  RecordPaymentUseCase,
  RegisterStudentUseCase,
  RejectPaymentUseCase,
  ResetDatabaseUseCase,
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
import { PrismaAuditLogRepository } from '@/infrastructure/prisma/AuditLogRepository';
import { PrismaPaymentRepository } from '@/infrastructure/prisma/PaymentRepository';
import { PrismaSequenceRepository } from '@/infrastructure/prisma/SequenceRepository';
import { PrismaStudentRepository } from '@/infrastructure/prisma/StudentRepository';
import { PrismaTransactionManager } from '@/infrastructure/prisma/TransactionManager';
import { PrismaUserRepository } from '@/infrastructure/prisma/UserRepository';
import { todayInAddis } from '@/lib/format/date';
import { prisma, truncateAllTables } from '../helpers/db';
import { seedTestActors, type TestActors } from '../helpers/factories';

describe('§5 Payment & Reporting Use Cases Integration', () => {
  const txManager = new PrismaTransactionManager(prisma);
  const studentRepo = new PrismaStudentRepository(prisma);
  const paymentRepo = new PrismaPaymentRepository(prisma);
  const auditRepo = new PrismaAuditLogRepository(prisma);
  const sequenceRepo = new PrismaSequenceRepository(prisma);
  const userRepo = new PrismaUserRepository(prisma);

  const registerStudent = new RegisterStudentUseCase(txManager);
  const recordPayment = new RecordPaymentUseCase(txManager);
  const verifyPayment = new VerifyPaymentUseCase(txManager);
  const rejectPayment = new RejectPaymentUseCase(txManager);
  const getPayments = new GetPaymentsUseCase(paymentRepo);
  const getStudents = new GetStudentsUseCase(studentRepo, paymentRepo, sequenceRepo);
  const getStats = new GetSystemStatsUseCase(prisma);
  const getDashboardAnalytics = new GetDashboardAnalyticsUseCase(prisma);
  const updateStatus = new UpdateStudentStatusUseCase(txManager);
  const getCocReport = new GetCOCReadyReportUseCase(studentRepo, paymentRepo);
  const getAuditLogs = new GetAuditLogsUseCase(auditRepo);
  const getUsers = new GetUsersUseCase(userRepo);
  const resetDb = new ResetDatabaseUseCase();

  let actors: TestActors;

  beforeEach(async () => {
    await truncateAllTables();
    actors = await seedTestActors();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('BE-5-01..24: RecordPaymentUseCase validates bounds, duplicates, and projected balance', async () => {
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
        totalFee: '50000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: reg.student.studentId,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '20000.00',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'TELEBIRR',
        transactionNumber: 'TX-PAY-1',
      },
      actors.superAdmin,
    );

    expect(p1.verificationStatus).toBe('PENDING');
    expect(p1.paymentId).toMatch(/^SOL-PAY-\d{4}-\d{6}$/);
    expect(p1.receiptNumber).toMatch(/^SOL-REC-\d{4}-\d{6}$/);
    expect(p1.remainingBalance).toBe('30000.00');
    expect(p1.paymentDate).toBe(todayInAddis());

    // Duplicate transaction number with whitespace
    await expect(
      recordPayment.execute(
        {
          studentId: reg.student.id,
          paymentCategory: 'SECOND_ROUND',
          paidAmount: '10000',
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'CASH',
          transactionNumber: '  TX-PAY-1  ',
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(ConflictError);

    // Future date rejected
    const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    await expect(
      recordPayment.execute(
        {
          studentId: reg.student.id,
          paymentCategory: 'SECOND_ROUND',
          paidAmount: '10000',
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'CASH',
          transactionNumber: 'TX-FUT',
          paymentDate: tomorrow,
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow('Validation Error: Payment date cannot be in the future.');

    // Pre-registration date rejected
    await expect(
      recordPayment.execute(
        {
          studentId: reg.student.id,
          paymentCategory: 'SECOND_ROUND',
          paidAmount: '10000',
          payerName: 'Abebe',
          paidAccount: '0912345678',
          paymentMethod: 'CASH',
          transactionNumber: 'TX-PAST',
          paymentDate: '2020-01-01',
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(
      "Validation Error: Payment date cannot precede the trainee's registration date.",
    );

    await expect(
      recordPayment.execute(
        {
          studentId: 'SOL-9999-99999',
          paymentCategory: 'FIRST_ROUND',
          paidAmount: 100,
          payerName: 'A',
          paidAccount: '1',
          paymentMethod: 'CASH',
          transactionNumber: 'TX-MISS',
        },
        actors.subAdminA,
      ),
    ).rejects.toThrow(NotFoundError);

    for (const bad of [
      {
        paidAmount: 0,
        msg: 'Validation Error: Payment amount must be a valid positive number greater than 0 ETB.',
      },
      { paidAmount: 100, payerName: '  ', msg: 'Validation Error: Payer full name is required.' },
      {
        paidAmount: 100,
        paidAccount: '  ',
        msg: 'Validation Error: Paid account / phone number is required.',
      },
    ]) {
      await expect(
        recordPayment.execute(
          {
            studentId: reg.student.id,
            paymentCategory: 'FIRST_ROUND',
            paidAmount: bad.paidAmount,
            payerName: bad.payerName ?? 'Abebe',
            paidAccount: bad.paidAccount ?? '0912345678',
            paymentMethod: 'CASH',
            transactionNumber: 'TX-BAD',
          },
          actors.subAdminA,
        ),
      ).rejects.toThrow(bad.msg);
    }

    // Multiple payments without a transaction number are permitted (stored as null)
    const cash1 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'SECOND_ROUND',
        paidAmount: 500,
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CASH',
        transactionNumber: '  ',
      },
      actors.subAdminA,
    );
    const cash2 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'ADDITIONAL',
        paidAmount: 500,
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CASH',
        transactionNumber: null,
      },
      actors.subAdminA,
    );
    expect(cash1.transactionNumber).toBeNull();
    expect(cash2.transactionNumber).toBeNull();
  });

  it('BE-5-30..42: VerifyPaymentUseCase is atomic under concurrency and audits SELF_VERIFICATION', async () => {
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
        totalFee: '50000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '20000.00',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CBE',
        transactionNumber: 'TX-CONC-1',
      },
      actors.superAdmin,
    );

    await expect(verifyPayment.execute(p1.id, actors.subAdminA)).rejects.toThrow(
      'Access Denied: Only Super Admin can verify payments.',
    );

    const results = await Promise.allSettled([
      verifyPayment.execute(p1.id, actors.superAdmin),
      verifyPayment.execute(p1.id, actors.superAdmin),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const updatedStudent = await getStudents.getById(reg.student.id);
    expect(updatedStudent?.remainingBalance).toBe('30000.00');
    expect(updatedStudent?.verifiedPaidAmount).toBe('20000.00');

    const logs = await getAuditLogs.execute(actors.superAdmin, { actionType: 'VERIFY_PAYMENT' });
    expect(logs.total).toBe(1);
    expect(logs.data[0]?.payload).toMatchObject({ SELF_VERIFICATION: true });
  });

  it('BE-5-50..59: RejectPaymentUseCase validates reason and is terminal', async () => {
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
        totalFee: '50000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '20000.00',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'CBE',
        transactionNumber: 'TX-REJ-1',
      },
      actors.subAdminA,
    );

    await expect(rejectPayment.execute(p1.id, 'Invalid slip', actors.subAdminA)).rejects.toThrow(
      'Access Denied: Only Super Admin can reject payments.',
    );
    await expect(rejectPayment.execute(p1.id, '   ', actors.superAdmin)).rejects.toThrow(
      ValidationError,
    );
    await expect(rejectPayment.execute(p1.id, 'bad', actors.superAdmin)).rejects.toThrow(
      ValidationError,
    );

    const rejected = await rejectPayment.execute(
      p1.id,
      'Receipt reference does not match bank statement',
      actors.superAdmin,
    );
    expect(rejected.verificationStatus).toBe('REJECTED');

    await expect(verifyPayment.execute(p1.id, actors.superAdmin)).rejects.toThrow(
      InvalidStateError,
    );
    await expect(
      rejectPayment.execute(p1.id, 'Duplicate reject attempt', actors.superAdmin),
    ).rejects.toThrow(InvalidStateError);
  });

  it('BE-5-70..93: search by tx/receipt, stats aggregates, COC report, audit RBAC, role-scoped payments', async () => {
    const s1 = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251911223344',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '10000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: s1.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '10000.00',
        payerName: 'Abebe',
        paidAccount: '0911223344',
        paymentMethod: 'CASH',
        transactionNumber: 'TX-SEARCH-999',
      },
      actors.subAdminA,
    );
    await verifyPayment.execute(p1.id, actors.superAdmin);
    await updateStatus.execute(s1.student.id, 'COC_READY', actors.superAdmin);

    const byTx = await getStudents.execute({ search: 'TX-SEARCH-999' });
    expect(byTx.data).toHaveLength(1);
    expect(byTx.data[0]?.id).toBe(s1.student.id);

    const byRec = await getStudents.execute({ search: p1.receiptNumber });
    expect(byRec.data).toHaveLength(1);

    const stats = await getStats.execute();
    expect(stats).toEqual({
      totalStudents: 1,
      activeStudents: 0,
      cocReadyStudents: 1,
      pendingApprovalsCount: 0,
      pendingApprovalsAmount: '0.00',
      totalVerifiedCollected: '10000.00',
      totalOutstandingBalance: '0.00',
    });

    const coc = await getCocReport.execute({ category: 'excavator' });
    expect(coc).toHaveLength(1);
    await expect(
      getCocReport.execute({ fromDate: '2026-12-10', toDate: '2026-12-01' }),
    ).rejects.toThrow(ValidationError);

    await expect(getAuditLogs.execute(actors.subAdminA)).rejects.toThrow(
      'Access Denied: Only Super Administrator is authorized to inspect system audit logs.',
    );
    await expect(getAuditLogs.execute(actors.subAdminA)).rejects.toThrow(AuthorizationError);

    const subBPayments = await getPayments.execute({}, actors.subAdminB);
    expect(subBPayments.total).toBe(0);
    const subAPayments = await getPayments.execute({}, actors.subAdminA);
    expect(subAPayments.total).toBe(1);
    expect(await getPayments.getPending(actors.subAdminB)).toHaveLength(0);

    // GetUsersUseCase
    expect(await getUsers.getAll()).toHaveLength(4);
    expect(await getUsers.getSubAdmins()).toHaveLength(3);
    expect((await getUsers.getById(actors.superAdmin.id))?.username).toBe('superadmin');

    // GetStudentsUseCase peek, filters, pagination, sorting
    const peeked = await getStudents.getNextStudentCode();
    expect(peeked).toMatch(/^SOL-\d{4}-\d{5}$/);
    const filtered = await getStudents.execute({
      status: 'COC_READY',
      verificationStatus: 'VERIFIED',
      financialStatus: 'FULLY_PAID',
      sort: 'name.asc',
      page: 1,
      pageSize: 500,
    });
    expect(filtered.pageSize).toBe(100);
    expect(filtered.total).toBe(1);

    // ResetDatabaseUseCase
    await expect(resetDb.execute(actors.subAdminA, 'RESET_DEV_DATABASE')).rejects.toThrow(
      AuthorizationError,
    );
    await expect(resetDb.execute(actors.superAdmin, 'WRONG')).rejects.toThrow(ValidationError);
    await resetDb.execute(actors.superAdmin, 'RESET_DEV_DATABASE');
    expect(await prisma.user.count()).toBe(0);
  });

  it('GetDashboardAnalyticsUseCase aggregates historical People and Financial series accurately from DB', async () => {
    const s1 = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251911223344',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000.00',
      },
      actors.subAdminA,
    );
    const s2 = await registerStudent.execute(
      {
        firstName: 'Tigist',
        middleName: 'Mulugeta',
        lastName: 'Alemu',
        gender: 'Female',
        phone: '+251922334455',
        program: 'Heavy',
        machineryCategory: 'Loader',
        licenseType: 'L2',
        totalFee: '30000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: s1.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '20000.00',
        payerName: 'Abebe',
        paidAccount: '0911223344',
        paymentMethod: 'CBE',
        transactionNumber: 'TX-HIST-1',
      },
      actors.subAdminA,
    );
    const p2 = await recordPayment.execute(
      {
        studentId: s2.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '10000.00',
        payerName: 'Tigist',
        paidAccount: '0922334455',
        paymentMethod: 'CASH',
        transactionNumber: 'TX-HIST-2',
      },
      actors.subAdminA,
    );

    await verifyPayment.execute(p1.id, actors.superAdmin);
    await updateStatus.execute(s1.student.id, 'COC_READY', actors.superAdmin, {
      acknowledgeOutstandingBalance: true,
    });

    // Sub-admin scope: financial is null and summary redacts all monetary metrics
    const subAnalytics = await getDashboardAnalytics.execute('6m', { includeFinancial: false });
    expect(subAnalytics.financial).toBeNull();
    expect(subAnalytics.summary.verifiedCollected).toBeNull();
    expect(subAnalytics.summary.allTimeVerifiedCollected).toBeNull();
    expect(subAnalytics.summary.outstandingBalance).toBeNull();
    expect(subAnalytics.summary.pendingApprovalsAmount).toBeNull();
    expect(subAnalytics.summary.totalTrainees).toMatchObject({
      current: 2,
      previous: 0,
      delta: 2,
      percentageChange: null,
      direction: 'up',
    });
    expect(subAnalytics.people).toHaveLength(6);
    const latestPeople = subAnalytics.people[5];
    expect(latestPeople).toMatchObject({
      totalTrainees: 2,
      activeRoster: 1,
      cocReady: 1,
      pendingApprovals: 1, // p2 is still PENDING
    });

    // Super-admin scope: financial matches verified & outstanding balances
    const superAnalytics = await getDashboardAnalytics.execute('30d', { includeFinancial: true });
    expect(superAnalytics.financial).toHaveLength(30);
    const latestFin = superAnalytics.financial?.[29];
    expect(latestFin).toMatchObject({
      verifiedCollected: 20000,
      outstandingBalance: 60000, // (50k - 20k) + 30k = 60k
    });
    expect(superAnalytics.summary.verifiedCollected).toMatchObject({
      current: 20000,
      previous: 0,
      delta: 20000,
      direction: 'up',
    });
    expect(superAnalytics.summary.outstandingBalance?.current).toBe(60000);
    expect(superAnalytics.summary.pendingApprovalsAmount).toBe(10000);

    // Archive s1: blocked without acknowledgement because 30,000 ETB remains unpaid
    await expect(
      updateStatus.execute(s1.student.id, 'ARCHIVED', actors.superAdmin),
    ).rejects.toThrow(InvalidStateError);

    // With acknowledgement: stamps archivedAt, excluded from totalTrainees/totalStudents,
    // outstanding totals & default Students list, still visible under ARCHIVED / ALL
    const archivedS1 = await updateStatus.execute(s1.student.id, 'ARCHIVED', actors.superAdmin, {
      acknowledgeOutstandingBalance: true,
    });
    expect(archivedS1.archivedAt).not.toBeNull();

    const afterArchiveStats = await getStats.execute();
    expect(afterArchiveStats.totalStudents).toBe(1);
    expect(afterArchiveStats.activeStudents).toBe(1);
    expect(afterArchiveStats.cocReadyStudents).toBe(0);
    expect(afterArchiveStats.totalVerifiedCollected).toBe('0.00');
    expect(afterArchiveStats.totalOutstandingBalance).toBe('30000.00');

    const afterArchiveAnalytics = await getDashboardAnalytics.execute('6m', {
      includeFinancial: true,
    });
    expect(afterArchiveAnalytics.summary.totalTrainees.current).toBe(1);
    expect(afterArchiveAnalytics.people[5]?.totalTrainees).toBe(1);
    expect(afterArchiveAnalytics.summary.verifiedCollected?.current).toBe(0);
    expect(afterArchiveAnalytics.summary.allTimeVerifiedCollected).toBe(0);
    expect(afterArchiveAnalytics.summary.outstandingBalance?.current).toBe(30000);

    const defaultList = await getStudents.execute({});
    expect(defaultList.data.map((s) => s.id)).toEqual([s2.student.id]);

    const archivedList = await getStudents.execute({ status: 'ARCHIVED' });
    expect(archivedList.data.map((s) => s.id)).toEqual([s1.student.id]);

    const allList = await getStudents.execute({ status: 'ALL' });
    expect(allList.total).toBe(2);

    const reportPayments = await getPayments.getAllForReport({}, actors.superAdmin);
    expect(reportPayments.find((p) => p.id === p1.id)?.studentStatus).toBe('ARCHIVED');
    expect(reportPayments.find((p) => p.id === p2.id)?.studentStatus).toBe('ACTIVE');

    const currentReportPayments = await getPayments.getAllForReport(
      { studentScope: 'current' },
      actors.superAdmin,
    );
    expect(currentReportPayments.map((p) => p.id)).toEqual([p2.id]);

    const archivedReportPayments = await getPayments.getAllForReport(
      { studentScope: 'archived' },
      actors.superAdmin,
    );
    expect(archivedReportPayments.map((p) => p.id)).toEqual([p1.id]);
  });
});
