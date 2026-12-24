import 'server-only';
import type { Payment, Student } from '@/domain/entities';
import { enrichStudentWithLedger, enrichStudentWithTotals } from '@/domain/entities';
import { ValidationError } from '@/domain/errors/DomainError';
import type { IPaymentRepository, IStudentRepository } from '@/domain/ports';
import { formatAddisDate } from '@/lib/format/date';
import { Money } from '@/lib/format/money';
import type { COCReportFiltersDTO } from '../../dtos';

export class GetCOCReadyReportUseCase {
  constructor(
    private readonly studentRepo: IStudentRepository,
    private readonly paymentRepo: IPaymentRepository,
  ) {}

  public async execute(filters?: COCReportFiltersDTO): Promise<Student[]> {
    const { fromDate, toDate, category } = filters ?? {};

    if (fromDate && toDate && fromDate > toDate) {
      throw new ValidationError('Validation Error: fromDate cannot be after toDate.');
    }

    let allCandidates: Student[];
    if (this.studentRepo.findAllByStatus) {
      allCandidates = await this.studentRepo.findAllByStatus('COC_READY', category);
    } else {
      allCandidates = [];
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
    }

    const filtered = allCandidates.filter((s) => {
      if (s.status !== 'COC_READY' || !s.cocTransitionAt) return false;
      const transDate = formatAddisDate(s.cocTransitionAt);
      if (fromDate && transDate < fromDate) return false;
      if (toDate && transDate > toDate) return false;
      return true;
    });

    if (filtered.length === 0) {
      return [];
    }

    const ids = filtered.map((s) => s.id);
    if (this.paymentRepo.getLedgerSummariesByStudentIds) {
      const summaries = await this.paymentRepo.getLedgerSummariesByStudentIds(ids);
      return filtered.map((student) =>
        enrichStudentWithTotals(
          student,
          summaries.get(student.id) ?? {
            verifiedPaidAmount: Money.zero(),
            pendingPaidAmount: Money.zero(),
          },
        ),
      );
    }

    if (this.paymentRepo.findByStudentIds) {
      const allPayments = await this.paymentRepo.findByStudentIds(ids);
      const paymentsByStudent = new Map<string, Payment[]>();
      for (const payment of allPayments) {
        if (!payment.studentId) continue;
        const list = paymentsByStudent.get(payment.studentId);
        if (list) {
          list.push(payment);
        } else {
          paymentsByStudent.set(payment.studentId, [payment]);
        }
      }
      return filtered.map((student) =>
        enrichStudentWithLedger(student, paymentsByStudent.get(student.id) ?? []),
      );
    }

    const paymentsList = await Promise.all(
      filtered.map((s) => this.paymentRepo.findByStudentId(s.id)),
    );

    return filtered.map((student, idx) =>
      enrichStudentWithLedger(student, paymentsList[idx] ?? []),
    );
  }
}

