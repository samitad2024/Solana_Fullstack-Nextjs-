import 'server-only';
import type { Payment, Student } from '@/domain/entities';
import { enrichStudentWithLedger } from '@/domain/entities';
import type {
  IPaymentRepository,
  ISequenceRepository,
  IStudentRepository,
  PaginatedResult,
  StudentFilterQuery,
} from '@/domain/ports';
import type { StudentFiltersDTO } from '../../dtos';

export class GetStudentsUseCase {
  constructor(
    private readonly studentRepo: IStudentRepository,
    private readonly paymentRepo: IPaymentRepository,
    private readonly sequenceRepo: ISequenceRepository,
  ) {}

  public async execute(filters?: StudentFiltersDTO): Promise<PaginatedResult<Student>> {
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

    // Batch-fetch payments for the returned page to avoid N+1 queries
    const paymentsByStudent = new Map<string, Payment[]>();
    const allPagePayments = await Promise.all(
      paged.data.map((s) => this.paymentRepo.findByStudentId(s.id)),
    );
    paged.data.forEach((student, idx) => {
      paymentsByStudent.set(student.id, allPagePayments[idx] ?? []);
    });

    return {
      ...paged,
      data: paged.data.map((student) =>
        enrichStudentWithLedger(student, paymentsByStudent.get(student.id) ?? []),
      ),
    };
  }

  public async getById(idOrCode: string): Promise<Student | null> {
    const student = await this.studentRepo.findByIdOrCode(idOrCode);
    if (!student) return null;
    const studentPayments = await this.paymentRepo.findByStudentId(student.id);
    return enrichStudentWithLedger(student, studentPayments);
  }

  public async getNextStudentCode(): Promise<string> {
    return this.sequenceRepo.peekNextStudentCode();
  }
}

