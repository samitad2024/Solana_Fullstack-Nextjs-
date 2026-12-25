import 'server-only';
import {
  Prisma,
  type Payment as PrismaPayment,
  type PaymentProof as PrismaPaymentProof,
} from '@/generated/prisma/client';
import type {
  Payment,
  PaymentProof,
  StudentLedgerTotals,
  StudentSnapshot,
  StudentStatus,
} from '@/domain/entities';
import type {
  CreatePaymentInput,
  IPaymentRepository,
  PaginatedResult,
  PaymentFilterQuery,
  UpdatePaymentInput,
} from '@/domain/ports';
import { formatAddisDate } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import { prisma, type PrismaClientOrTx } from './client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PaymentRowWithRelations = PrismaPayment & {
  recorder?: { fullName: string } | null;
  verifier?: { fullName: string } | null;
  student?: { status: StudentStatus } | null;
  proofs?: PrismaPaymentProof[];
};

function mapProof(row: PrismaPaymentProof): PaymentProof {
  return {
    id: row.id,
    paymentId: row.paymentId,
    fileName: row.fileName,
    fileType: row.fileType,
    fileSize: row.fileSize,
    checksumSha256: row.checksumSha256,
    uploadedBy: row.uploadedBy,
    uploadedAt: row.uploadedAt.toISOString(),
  };
}

function mapSnapshot(raw: Prisma.JsonValue | null): StudentSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj['studentId'] === 'string' &&
    typeof obj['studentCode'] === 'string' &&
    typeof obj['fullName'] === 'string'
  ) {
    return {
      studentId: obj['studentId'],
      studentCode: obj['studentCode'],
      fullName: obj['fullName'],
      machineryCategory: String(obj['machineryCategory'] ?? ''),
      licenseType: String(obj['licenseType'] ?? ''),
      program: String(obj['program'] ?? ''),
    };
  }
  return null;
}

export function mapPayment(row: PaymentRowWithRelations): Payment {
  const snapshot = mapSnapshot(row.studentSnapshot);
  return {
    id: row.id,
    paymentId: row.paymentId,
    studentId: row.studentId,
    studentName: row.studentName ?? snapshot?.fullName ?? null,
    studentCode: row.studentCode ?? snapshot?.studentCode ?? null,
    machineryCategory: row.machineryCategory ?? snapshot?.machineryCategory ?? null,
    paymentCategory: row.paymentCategory,
    paidAmount: Money.fromPrisma(row.paidAmount),
    remainingBalance: Money.fromPrisma(row.remainingBalance),
    payerName: row.payerName,
    paidAccount: row.paidAccount,
    paymentMethod: row.paymentMethod,
    transactionNumber: row.transactionNumber,
    receiptNumber: row.receiptNumber,
    paymentDate: formatAddisDate(row.paymentDate),
    verificationStatus: row.verificationStatus,
    rejectionReason: row.rejectionReason,
    recordedBy: row.recordedBy,
    recordedByName: row.recorder?.fullName ?? null,
    verifiedBy: row.verifiedBy,
    verifiedByName: row.verifier?.fullName ?? null,
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
    studentStatus: row.student?.status ?? null,
    studentStatusAtDeletion: row.studentStatusAtDeletion,
    studentSnapshot: snapshot,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    proofs: (row.proofs ?? []).map(mapProof),
  };
}

const paymentInclude = {
  recorder: { select: { fullName: true } },
  verifier: { select: { fullName: true } },
  student: { select: { status: true } },
  proofs: { orderBy: { uploadedAt: 'asc' as const } },
};

const reportPaymentInclude = {
  recorder: { select: { fullName: true } },
  verifier: { select: { fullName: true } },
  student: { select: { status: true } },
};

function buildPaymentWhere(query: Omit<PaymentFilterQuery, 'page' | 'pageSize'>): Prisma.PaymentWhereInput {
  const where: Prisma.PaymentWhereInput = {};

  if (query.recordedBy) {
    where.recordedBy = query.recordedBy;
  }
  if (query.verificationStatus && query.verificationStatus !== 'ALL') {
    where.verificationStatus = query.verificationStatus;
  }
  if (query.method && query.method !== 'ALL') {
    where.paymentMethod = query.method;
  }
  if (query.category && query.category !== 'ALL') {
    where.paymentCategory = query.category;
  }
  if (query.studentId) {
    where.studentId = query.studentId;
  }
  if (query.studentScope === 'current') {
    where.student = { status: { in: ['ACTIVE', 'COC_READY'] } };
  } else if (query.studentScope === 'archived') {
    where.student = { status: 'ARCHIVED' };
  }
  if (query.from || query.to) {
    where.paymentDate = {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00Z`) } : {}),
      ...(query.to ? { lte: new Date(`${query.to}T23:59:59Z`) } : {}),
    };
  }

  return where;
}

export class PrismaPaymentRepository implements IPaymentRepository {
  constructor(private readonly db: PrismaClientOrTx = prisma) {}

  async findAll(): Promise<Payment[]> {
    const rows = await this.db.payment.findMany({
      include: paymentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapPayment);
  }

  async findAllForReport(query: Omit<PaymentFilterQuery, 'page' | 'pageSize'>): Promise<Payment[]> {
    const where = buildPaymentWhere(query);
    const rows = await this.db.payment.findMany({
      where,
      include: reportPaymentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapPayment);
  }

  async findManyPaginated(query: PaymentFilterQuery): Promise<PaginatedResult<Payment>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const skip = (page - 1) * pageSize;

    const where = buildPaymentWhere(query);

    const [total, rows] = await Promise.all([
      this.db.payment.count({ where }),
      this.db.payment.findMany({
        where,
        include: paymentInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    return {
      data: rows.map(mapPayment),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async findByIdOrCode(idOrCode: string): Promise<Payment | null> {
    const trimmed = idOrCode.trim();
    const row = await this.db.payment.findFirst({
      where: UUID_REGEX.test(trimmed)
        ? { id: trimmed }
        : { paymentId: { equals: trimmed, mode: 'insensitive' } },
      include: paymentInclude,
    });
    return row ? mapPayment(row) : null;
  }

  async findByStudentId(studentId: string): Promise<Payment[]> {
    const rows = await this.db.payment.findMany({
      where: { studentId },
      include: paymentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapPayment);
  }

  async findByStudentIds(studentIds: string[]): Promise<Payment[]> {
    if (studentIds.length === 0) {
      return [];
    }
    const rows = await this.db.payment.findMany({
      where: { studentId: { in: studentIds } },
      include: paymentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapPayment);
  }

  async getLedgerSummariesByStudentIds(
    studentIds: string[],
  ): Promise<Map<string, StudentLedgerTotals>> {
    const summaries = new Map<string, StudentLedgerTotals>();
    if (studentIds.length === 0) {
      return summaries;
    }

    const rows = await this.db.$queryRaw<
      Array<{
        studentId: string;
        verifiedPaidAmount: string;
        pendingPaidAmount: string;
        rejectedPaymentCount: number;
      }>
    >`
      WITH per_student AS (
        SELECT
          p.student_id,
          COALESCE(SUM(p.paid_amount) FILTER (WHERE p.verification_status = 'VERIFIED'), 0)::text AS "verifiedPaidAmount",
          COALESCE(SUM(p.paid_amount) FILTER (WHERE p.verification_status = 'PENDING'), 0)::text AS "pendingPaidAmount",
          MAX(COALESCE(p.verified_at, p.updated_at)) FILTER (WHERE p.verification_status = 'VERIFIED') AS "lastVerifiedAt"
        FROM payments p
        WHERE p.student_id = ANY(${studentIds}::uuid[])
        GROUP BY p.student_id
      ),
      unresolved_rejected AS (
        SELECT
          p.student_id,
          COUNT(*)::int AS "rejectedPaymentCount"
        FROM payments p
        JOIN per_student ps ON ps.student_id = p.student_id
        WHERE p.verification_status = 'REJECTED'
          AND (
            ps."lastVerifiedAt" IS NULL
            OR COALESCE(p.verified_at, p.updated_at) > ps."lastVerifiedAt"
          )
        GROUP BY p.student_id
      )
      SELECT
        ps.student_id AS "studentId",
        ps."verifiedPaidAmount",
        ps."pendingPaidAmount",
        COALESCE(ur."rejectedPaymentCount", 0)::int AS "rejectedPaymentCount"
      FROM per_student ps
      LEFT JOIN unresolved_rejected ur ON ur.student_id = ps.student_id
    `;

    for (const row of rows) {
      summaries.set(row.studentId, {
        verifiedPaidAmount: Money.fromPrisma(row.verifiedPaidAmount),
        pendingPaidAmount: Money.fromPrisma(row.pendingPaidAmount),
        rejectedPaymentCount: Number(row.rejectedPaymentCount ?? 0),
      });
    }

    return summaries;
  }

  async findByTransactionNumber(transactionNumber: string): Promise<Payment | null> {
    const trimmed = transactionNumber.trim();
    if (!trimmed) {
      return null;
    }
    const row = await this.db.payment.findUnique({
      where: { transactionNumber: trimmed },
      include: paymentInclude,
    });
    return row ? mapPayment(row) : null;
  }

  async findPending(recordedBy?: string): Promise<Payment[]> {
    const rows = await this.db.payment.findMany({
      where: {
        verificationStatus: 'PENDING',
        ...(recordedBy ? { recordedBy } : {}),
      },
      include: paymentInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapPayment);
  }

  async create(input: CreatePaymentInput): Promise<Payment> {
    const row = await this.db.payment.create({
      data: {
        paymentId: input.paymentId,
        studentId: input.studentId,
        studentName: input.studentName,
        studentCode: input.studentCode,
        machineryCategory: input.machineryCategory,
        paymentCategory: input.paymentCategory,
        paidAmount: new Prisma.Decimal(input.paidAmount),
        remainingBalance: new Prisma.Decimal(input.remainingBalance),
        payerName: input.payerName.trim(),
        paidAccount: input.paidAccount.trim(),
        paymentMethod: input.paymentMethod,
        transactionNumber: input.transactionNumber?.trim() || null,
        receiptNumber: input.receiptNumber,
        paymentDate: input.paymentDate,
        verificationStatus: 'PENDING',
        recordedBy: input.recordedBy,
      },
      include: paymentInclude,
    });
    return mapPayment(row);
  }

  async updateIfPending(id: string, input: UpdatePaymentInput): Promise<Payment | null> {
    const result = await this.db.payment.updateMany({
      where: {
        id,
        verificationStatus: 'PENDING',
      },
      data: {
        ...(input.paymentCategory !== undefined ? { paymentCategory: input.paymentCategory } : {}),
        ...(input.paidAmount !== undefined
          ? { paidAmount: new Prisma.Decimal(input.paidAmount) }
          : {}),
        ...(input.remainingBalance !== undefined
          ? { remainingBalance: new Prisma.Decimal(input.remainingBalance) }
          : {}),
        ...(input.payerName !== undefined ? { payerName: input.payerName.trim() } : {}),
        ...(input.paidAccount !== undefined ? { paidAccount: input.paidAccount.trim() } : {}),
        ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.transactionNumber !== undefined
          ? { transactionNumber: input.transactionNumber?.trim() || null }
          : {}),
        ...(input.paymentDate !== undefined ? { paymentDate: input.paymentDate } : {}),
      },
    });
    if (result.count === 0) {
      return null;
    }
    return this.findByIdOrCode(id);
  }

  async verifyIfPending(id: string, verifiedBy: string, verifiedAt: Date): Promise<Payment | null> {
    const result = await this.db.payment.updateMany({
      where: {
        id,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedBy,
        verifiedAt,
        rejectionReason: null,
      },
    });
    if (result.count === 0) {
      return null;
    }
    return this.findByIdOrCode(id);
  }

  async rejectIfPending(
    id: string,
    verifiedBy: string,
    verifiedAt: Date,
    reason: string,
  ): Promise<Payment | null> {
    const result = await this.db.payment.updateMany({
      where: {
        id,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'REJECTED',
        verifiedBy,
        verifiedAt,
        rejectionReason: reason.trim(),
      },
    });
    if (result.count === 0) {
      return null;
    }
    return this.findByIdOrCode(id);
  }

  async updateRemainingBalance(id: string, remainingBalance: string): Promise<void> {
    await this.db.payment.update({
      where: { id },
      data: { remainingBalance: new Prisma.Decimal(remainingBalance) },
    });
  }

  async updateMachineryCategoryByStudentId(
    studentId: string,
    machineryCategory: string,
  ): Promise<void> {
    await this.db.payment.updateMany({
      where: { studentId },
      data: { machineryCategory },
    });
  }

  async updateStudentNameByStudentId(studentId: string, studentName: string): Promise<void> {
    await this.db.payment.updateMany({
      where: { studentId },
      data: { studentName },
    });
  }

  async detachFromPurgedStudent(
    studentId: string,
    snapshot: StudentSnapshot,
    statusAtDeletion = 'COC_COMPLETED',
  ): Promise<number> {
    const result = await this.db.payment.updateMany({
      where: { studentId },
      data: {
        studentStatusAtDeletion: statusAtDeletion,
        studentSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        studentId: null,
      },
    });
    return result.count;
  }

  async findProofById(proofId: string): Promise<PaymentProof | null> {
    const row = await this.db.paymentProof.findUnique({ where: { id: proofId } });
    return row ? mapProof(row) : null;
  }

  async findProofByChecksum(checksumSha256: string): Promise<PaymentProof | null> {
    const row = await this.db.paymentProof.findFirst({
      where: { checksumSha256 },
    });
    return row ? mapProof(row) : null;
  }

  async countProofsByPaymentId(paymentId: string): Promise<number> {
    return this.db.paymentProof.count({ where: { paymentId } });
  }

  async createProof(input: {
    paymentId: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    storageKey: string;
    checksumSha256: string;
    uploadedBy: string;
  }): Promise<PaymentProof> {
    const row = await this.db.paymentProof.create({
      data: {
        paymentId: input.paymentId,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSize: input.fileSize,
        storageKey: input.storageKey,
        checksumSha256: input.checksumSha256,
        uploadedBy: input.uploadedBy,
      },
    });
    return mapProof(row);
  }
}
