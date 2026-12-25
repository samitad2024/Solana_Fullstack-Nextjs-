import 'server-only';
import {
  ArchiveCompletedCOCStudentsUseCase,
  GetAuditLogsUseCase,
  GetCOCReadyReportUseCase,
  GetDashboardAnalyticsUseCase,
  GetPaymentsUseCase,
  GetStudentsUseCase,
  GetSystemStatsUseCase,
  GetUsersUseCase,
  ManageSubAdminUseCase,
  PermanentDeleteStudentsUseCase,
  PurgeCompletedCOCStudentsUseCase,
  RecordPaymentUseCase,
  RegisterStudentUseCase,
  RejectPaymentUseCase,
  ResetDatabaseUseCase,
  UpdatePaymentUseCase,
  UpdateStudentDetailsUseCase,
  UpdateStudentStatusUseCase,
  VerifyPaymentUseCase,
} from '@/application';
import { prisma } from './prisma/client';
import { PrismaAuditLogRepository } from './prisma/AuditLogRepository';
import { PrismaPaymentRepository } from './prisma/PaymentRepository';
import { PrismaSequenceRepository } from './prisma/SequenceRepository';
import { PrismaStudentRepository } from './prisma/StudentRepository';
import { PrismaTransactionManager } from './prisma/TransactionManager';
import { PrismaUserRepository } from './prisma/UserRepository';

export function createContainer() {
  const userRepo = new PrismaUserRepository(prisma);
  const studentRepo = new PrismaStudentRepository(prisma);
  const paymentRepo = new PrismaPaymentRepository(prisma);
  const auditLogRepo = new PrismaAuditLogRepository(prisma);
  const sequenceRepo = new PrismaSequenceRepository(prisma);
  const txManager = new PrismaTransactionManager(prisma);

  return {
    userRepo,
    studentRepo,
    paymentRepo,
    auditLogRepo,
    sequenceRepo,
    txManager,
    registerStudent: new RegisterStudentUseCase(txManager),
    getStudents: new GetStudentsUseCase(studentRepo, paymentRepo, sequenceRepo),
    updateStudentDetails: new UpdateStudentDetailsUseCase(txManager),
    updateStudentStatus: new UpdateStudentStatusUseCase(txManager),
    purgeCompletedCOCStudents: new PurgeCompletedCOCStudentsUseCase(txManager),
    permanentDeleteStudents: new PermanentDeleteStudentsUseCase(txManager),
    archiveCompletedCOCStudents: new ArchiveCompletedCOCStudentsUseCase(txManager),
    recordPayment: new RecordPaymentUseCase(txManager),
    updatePayment: new UpdatePaymentUseCase(txManager),
    verifyPayment: new VerifyPaymentUseCase(txManager),
    rejectPayment: new RejectPaymentUseCase(txManager),
    getPayments: new GetPaymentsUseCase(paymentRepo),
    getSystemStats: new GetSystemStatsUseCase(prisma),
    getDashboardAnalytics: new GetDashboardAnalyticsUseCase(prisma),
    getCOCReadyReport: new GetCOCReadyReportUseCase(studentRepo, paymentRepo),
    getAuditLogs: new GetAuditLogsUseCase(auditLogRepo),
    getUsers: new GetUsersUseCase(userRepo),
    manageSubAdmin: new ManageSubAdminUseCase(txManager),
    resetDatabase: new ResetDatabaseUseCase(),
  };
}

export type AppContainer = ReturnType<typeof createContainer>;
