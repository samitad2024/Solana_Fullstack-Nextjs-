import 'server-only';
import type { Payment, Student } from '@/domain/entities';
import { enrichStudentWithLedger, enrichStudentWithTotals } from '@/domain/entities';
import type {
  IPaymentRepository,
  ISequenceRepository,
  IStudentRepository,
  PaginatedResult,
  StudentFilterQuery,
} from '@/domain/ports';
import { Money } from '@/lib/format/money';
import type { StudentFiltersDTO } from '../../dtos';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GetStudentsOptions {
  includePayments?: boolean;
}

export class GetStudentsUseCase {
  constructor(
    private readonly studentRepo: IStudentRepository,
    private readonly paymentRepo: IPaymentRepository,
    private readonly sequenceRepo: ISequenceRepository,
  ) {}

  public async execute(
    filters?: StudentFiltersDTO,
    options?: GetStudentsOptions,
  ): Promise<PaginatedResult<Student>> {
    const query: StudentFilterQuery = {
      ...(filters?.search ? { q: filters.search } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.category ? { category: filters.category } : {}),
      ...(filters?.verificationStatus === 'VERIFIED' ||
      filters?.verificationStatus === 'PENDING' ||
      filters?.verificationStatus === 'ALL'
        ? { verificationStatus: filters.verificationStatus }
        : {}),
      ...(filters?.financialStatus === 'FULLY_PAID' ||
      filters?.financialStatus === 'UNPAID' ||
      filters?.financialStatus === 'ALL'
        ? { financialStatus: filters.financialStatus }
        : {}),
      ...(filters?.sort ? { sort: filters.sort } : {}),
      page: filters?.page ?? 1,
      pageSize: filters?.pageSize ?? 25,
    };

    const paged = await this.studentRepo.findManyPaginated(query);
    if (paged.data.length === 0) {
      return paged;
    }

    const ids = paged.data.map((s) => s.id);
    const includePayments = options?.includePayments ?? true;

    if (!includePayments && this.paymentRepo.getLedgerSummariesByStudentIds) {
      const summaries = await this.paymentRepo.getLedgerSummariesByStudentIds(ids);
      return {
        ...paged,
        data: paged.data.map((student) =>
          enrichStudentWithTotals(
            student,
            summaries.get(student.id) ?? {
              verifiedPaidAmount: Money.zero(),
              pendingPaidAmount: Money.zero(),
            },
          ),
        ),
      };
    }

    // Batch-fetch payments for the returned page in a single query
    const paymentsByStudent = new Map<string, Payment[]>();
    if (this.paymentRepo.findByStudentIds) {
      const allPayments = await this.paymentRepo.findByStudentIds(ids);
      for (const payment of allPayments) {
        if (!payment.studentId) continue;
        const list = paymentsByStudent.get(payment.studentId);
        if (list) {
          list.push(payment);
        } else {
          paymentsByStudent.set(payment.studentId, [payment]);
        }
      }
    } else {
      const allPagePayments = await Promise.all(
        paged.data.map((s) => this.paymentRepo.findByStudentId(s.id)),
      );
      paged.data.forEach((student, idx) => {
        paymentsByStudent.set(student.id, allPagePayments[idx] ?? []);
      });
    }

    return {
      ...paged,
      data: paged.data.map((student) =>
        enrichStudentWithLedger(student, paymentsByStudent.get(student.id) ?? []),
      ),
    };
  }

  public async getById(idOrCode: string): Promise<Student | null> {
    const trimmed = idOrCode.trim();
    if (UUID_REGEX.test(trimmed)) {
      const [student, studentPayments] = await Promise.all([
        this.studentRepo.findByIdOrCode(trimmed),
        this.paymentRepo.findByStudentId(trimmed),
      ]);
      if (!student) return null;
      return enrichStudentWithLedger(student, studentPayments);
    }

    const student = await this.studentRepo.findByIdOrCode(trimmed);
    if (!student) return null;
    const studentPayments = await this.paymentRepo.findByStudentId(student.id);
    return enrichStudentWithLedger(student, studentPayments);
  }

  public async getNextStudentCode(): Promise<string> {
    return this.sequenceRepo.peekNextStudentCode();
  }
}

