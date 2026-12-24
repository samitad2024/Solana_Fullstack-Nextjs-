import 'server-only';
import type { Payment, User } from '@/domain/entities';
import type { IPaymentRepository, PaginatedResult, PaymentFilterQuery } from '@/domain/ports';

export class GetPaymentsUseCase {
  constructor(private readonly paymentRepo: IPaymentRepository) { }

  public async execute(
    query: PaymentFilterQuery = {},
    actor?: User,
  ): Promise<PaginatedResult<Payment>> {
    const scopedQuery: PaymentFilterQuery = {
      ...query,
      ...(actor && actor.role === 'SUB_ADMIN' ? { recordedBy: actor.id } : {}),
    };
    return this.paymentRepo.findManyPaginated(scopedQuery);
  }

  public async getPending(actor?: User): Promise<Payment[]> {
    const recordedBy = actor && actor.role === 'SUB_ADMIN' ? actor.id : undefined;
    return this.paymentRepo.findPending(recordedBy);
  }

  public async getAllForReport(
    query: Omit<PaymentFilterQuery, 'page' | 'pageSize'> = {},
    actor?: User,
  ): Promise<Payment[]> {
    const scopedBase: Omit<PaymentFilterQuery, 'page' | 'pageSize'> = {
      ...query,
      ...(actor && actor.role === 'SUB_ADMIN' ? { recordedBy: actor.id } : {}),
    };

    if (this.paymentRepo.findAllForReport) {
      return this.paymentRepo.findAllForReport(scopedBase);
    }

    const all: Payment[] = [];
    let page = 1;
    let totalPages = 1;

    do {
      const res = await this.paymentRepo.findManyPaginated({
        ...scopedBase,
        page,
        pageSize: 100,
      });
      all.push(...res.data);
      totalPages = res.totalPages;
      page += 1;
    } while (page <= totalPages);

    return all;
  }
}

