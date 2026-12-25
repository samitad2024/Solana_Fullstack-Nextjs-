// Domain Repository Ports (Dependency Inversion Interfaces)
// Inner layers depend strictly on these abstractions; infrastructure provides implementations.

import type {
  User,
  UserRole,
  UserWithPasswordHash,
  Student,
  StudentLedgerTotals,
  StudentStatus,
  Payment,
  PaymentCategory,
  PaymentMethod,
  PaymentProof,
  VerificationStatus,
  StudentSnapshot,
  AuditLog,
} from '../entities';

export interface PaginatedResult<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CreateUserInput {
  username: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
  mustChangePassword?: boolean;
  createdByUserId?: string | null;
}

export interface UpdateUserInput {
  isActive?: boolean;
  deactivatedAt?: Date | null;
  mustChangePassword?: boolean;
  passwordHash?: string;
  lastLoginAt?: Date | null;
  failedLoginCount?: number;
  lockedUntil?: Date | null;
}

export interface IUserRepository {
  findAll(): Promise<User[]>;
  findSubAdmins(): Promise<User[]>;
  findById(id: string): Promise<User | null>;
  findByUsernameWithHash(username: string): Promise<UserWithPasswordHash | null>;
  findByEmail(email: string): Promise<User | null>;
  countActiveSubAdmins(): Promise<number>;
  hasAuthoredRecords(userId: string): Promise<boolean>;
  create(input: CreateUserInput): Promise<User>;
  update(id: string, input: UpdateUserInput): Promise<User>;
  deleteHard(id: string): Promise<void>;
}

export interface CreateStudentInput {
  studentId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  phone: string;
  alternativePhone?: string | null;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
  program: string;
  machineryCategory: string;
  licenseType: string;
  totalFee: string;
  remainingBalance: string;
  createdBy: string;
}

export interface UpdateStudentInput {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  gender?: string;
  phone?: string;
  alternativePhone?: string | null;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
  program?: string;
  machineryCategory?: string;
  licenseType?: string;
  status?: StudentStatus;
  cocTransitionAt?: Date | null;
  archivedAt?: Date | null;
  remainingBalance?: string;
}

export interface StudentFilterQuery {
  q?: string;
  status?: StudentStatus | 'ALL';
  category?: string;
  verificationStatus?: 'VERIFIED' | 'PENDING' | 'ALL';
  financialStatus?: 'FULLY_PAID' | 'UNPAID' | 'ALL';
  sort?:
    | 'registeredAt.asc'
    | 'registeredAt.desc'
    | 'name.asc'
    | 'name.desc'
    | 'balance.asc'
    | 'balance.desc'
    | 'status.asc'
    | 'status.desc';
  page?: number;
  pageSize?: number;
}

export interface IStudentRepository {
  findAll(): Promise<Student[]>;
  findAllByStatus?(status: StudentStatus, category?: string): Promise<Student[]>;
  findManyPaginated(query: StudentFilterQuery): Promise<PaginatedResult<Student>>;
  findByIdOrCode(idOrCode: string): Promise<Student | null>;
  findByIdsOrCodes(idsOrCodes: string[]): Promise<Student[]>;
  lockById?(id: string): Promise<void>;
  create(input: CreateStudentInput): Promise<Student>;
  update(id: string, input: UpdateStudentInput): Promise<Student>;
  archiveMany(ids: string[], archivedAt?: Date): Promise<number>;
  deleteMany(ids: string[]): Promise<number>;
}

export interface CreatePaymentInput {
  paymentId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  machineryCategory: string;
  paymentCategory: PaymentCategory;
  paidAmount: string;
  remainingBalance: string;
  payerName: string;
  paidAccount: string;
  paymentMethod: PaymentMethod;
  transactionNumber: string | null;
  receiptNumber: string;
  paymentDate: Date;
  recordedBy: string;
}

export type FinancialReportScope = 'all' | 'current' | 'archived';

export interface PaymentFilterQuery {
  recordedBy?: string;
  verificationStatus?: VerificationStatus | 'ALL';
  method?: PaymentMethod | 'ALL';
  category?: PaymentCategory | 'ALL';
  studentId?: string;
  studentScope?: FinancialReportScope;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface UpdatePaymentInput {
  paymentCategory?: PaymentCategory;
  paidAmount?: string;
  remainingBalance?: string;
  payerName?: string;
  paidAccount?: string;
  paymentMethod?: PaymentMethod;
  transactionNumber?: string | null;
  paymentDate?: Date;
}

export interface IPaymentRepository {
  findAll(): Promise<Payment[]>;
  findAllForReport?(query: Omit<PaymentFilterQuery, 'page' | 'pageSize'>): Promise<Payment[]>;
  findManyPaginated(query: PaymentFilterQuery): Promise<PaginatedResult<Payment>>;
  findByIdOrCode(idOrCode: string): Promise<Payment | null>;
  findByStudentId(studentId: string): Promise<Payment[]>;
  findByStudentIds?(studentIds: string[]): Promise<Payment[]>;
  getLedgerSummariesByStudentIds?(studentIds: string[]): Promise<Map<string, StudentLedgerTotals>>;
  findByTransactionNumber(transactionNumber: string): Promise<Payment | null>;
  findPending(recordedBy?: string): Promise<Payment[]>;
  create(input: CreatePaymentInput): Promise<Payment>;
  updateIfPending?(id: string, input: UpdatePaymentInput): Promise<Payment | null>;
  verifyIfPending(id: string, verifiedBy: string, verifiedAt: Date): Promise<Payment | null>;
  rejectIfPending(
    id: string,
    verifiedBy: string,
    verifiedAt: Date,
    reason: string,
  ): Promise<Payment | null>;
  updateRemainingBalance(id: string, remainingBalance: string): Promise<void>;
  updateMachineryCategoryByStudentId(studentId: string, machineryCategory: string): Promise<void>;
  updateStudentNameByStudentId?(studentId: string, studentName: string): Promise<void>;
  detachFromPurgedStudent(
    studentId: string,
    snapshot: StudentSnapshot,
    statusAtDeletion?: string,
  ): Promise<number>;
  findProofById(proofId: string): Promise<PaymentProof | null>;
  findProofByChecksum(checksumSha256: string): Promise<PaymentProof | null>;
  countProofsByPaymentId(paymentId: string): Promise<number>;
  createProof(input: {
    paymentId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    storageKey: string;
    checksumSha256: string;
    uploadedBy: string;
  }): Promise<PaymentProof>;
}

export interface AppendAuditLogInput {
  userId?: string | null;
  actorName?: string | null;
  actionType: string;
  entityAffected: string;
  entityId: string;
  payload?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AuditLogFilterQuery {
  actionType?: string;
  entityAffected?: string;
  userId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface IAuditLogRepository {
  findAll(): Promise<AuditLog[]>;
  findManyPaginated(query: AuditLogFilterQuery): Promise<PaginatedResult<AuditLog>>;
  append(entry: AppendAuditLogInput): Promise<AuditLog>;
}

export interface ISequenceRepository {
  peekNextStudentCode(year?: number): Promise<string>;
  allocateStudentCode(year?: number): Promise<string>;
  allocatePaymentAndReceiptCodes(year?: number): Promise<{
    paymentId: string;
    receiptNumber: string;
  }>;
}

export interface TransactionContext {
  userRepo: IUserRepository;
  studentRepo: IStudentRepository;
  paymentRepo: IPaymentRepository;
  auditLogRepo: IAuditLogRepository;
  sequenceRepo: ISequenceRepository;
}

export interface ITransactionManager {
  runInTransaction<T>(fn: (ctx: TransactionContext) => Promise<T>): Promise<T>;
}
