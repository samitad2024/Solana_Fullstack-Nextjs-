import 'server-only';
import type { Student } from '@/domain/entities';
import { enrichStudentWithLedger } from '@/domain/entities';
import { ValidationError } from '@/domain/errors/DomainError';
import type { IPaymentRepository, IStudentRepository } from '@/domain/ports';
import { formatAddisDate } from '@/lib/format/date';
import type { COCReportFiltersDTO } from '../../dtos';

export class GetCOCReadyReportUseCase {
  constructor(
    private readonly studentRepo: IStudentRepository,
    private readonly paymentRepo: IPaymentRepository,
  ) { }

  public async execute(filters?: COCReportFiltersDTO): Promise<Student[]> {
    const { fromDate, toDate, category } = filters ?? {};

    if (fromDate && toDate && fromDate > toDate) {
      throw new ValidationError('Validation Error: fromDate cannot be after toDate.');
    }

    const allCandidates: Student[] = [];
    let page = 1;
    let totalPages = 1;

    do {
      const paged = await this.studentRepo.findManyPaginated({
        status: 'COC_READY',
        ...(category && category.toUpperCase() !== 'ALL' ? { category } : {}),
        page,
        pageSize: 100,
      });
      allCandidates.push(...paged.data);
      totalPages = paged.totalPages;
      page += 1;
    } while (page <= totalPages);

    const filtered = allCandidates.filter((s) => {
      if (s.status !== 'COC_READY' || !s.cocTransitionAt) return false;
      const transDate = formatAddisDate(s.cocTransitionAt);
      if (fromDate && transDate < fromDate) return false;
      if (toDate && transDate > toDate) return false;
      return true;
    });

    const paymentsList = await Promise.all(
      filtered.map((s) => this.paymentRepo.findByStudentId(s.id)),
    );

    return filtered.map((student, idx) =>
      enrichStudentWithLedger(student, paymentsList[idx] ?? []),
    );
  }
}

