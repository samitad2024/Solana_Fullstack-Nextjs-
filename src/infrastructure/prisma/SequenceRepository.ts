import 'server-only';
import type { ISequenceRepository } from '@/domain/ports';
import { currentYearInAddis } from '@/lib/format/date';
import { prisma, type PrismaClientOrTx } from './client';

export type SequenceName = 'STUDENT' | 'PAYMENT' | 'RECEIPT';

export class PrismaSequenceRepository implements ISequenceRepository {
  constructor(private readonly db: PrismaClientOrTx = prisma) { }

  private async allocate(name: SequenceName, year: number): Promise<number> {
    const rows = await this.db.$queryRaw<Array<{ current: number }>>`
      INSERT INTO sequences (name, year, current, updated_at)
      VALUES (${name}, ${year}, 1, now())
      ON CONFLICT (name, year)
      DO UPDATE SET current = sequences.current + 1, updated_at = now()
      RETURNING current
    `;
    const first = rows[0];
    if (!first) {
      throw new Error(`Failed to allocate sequence for ${name}-${year}`);
    }
    return first.current;
  }

  async peekNextStudentCode(year: number = currentYearInAddis()): Promise<string> {
    const existing = await this.db.sequence.findUnique({
      where: { name_year: { name: 'STUDENT', year } },
    });
    const next = (existing?.current ?? 0) + 1;
    return `SOL-${year}-${String(next).padStart(5, '0')}`;
  }

  async allocateStudentCode(year: number = currentYearInAddis()): Promise<string> {
    const next = await this.allocate('STUDENT', year);
    return `SOL-${year}-${String(next).padStart(5, '0')}`;
  }

  async allocatePaymentAndReceiptCodes(year: number = currentYearInAddis()): Promise<{
    paymentId: string;
    receiptNumber: string;
  }> {
    const paymentSeq = await this.allocate('PAYMENT', year);
    const receiptSeq = await this.allocate('RECEIPT', year);
    return {
      paymentId: `SOL-PAY-${year}-${String(paymentSeq).padStart(6, '0')}`,
      receiptNumber: `SOL-REC-${year}-${String(receiptSeq).padStart(6, '0')}`,
    };
  }
}

