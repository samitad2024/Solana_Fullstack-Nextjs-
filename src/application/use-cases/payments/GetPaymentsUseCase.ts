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
}

