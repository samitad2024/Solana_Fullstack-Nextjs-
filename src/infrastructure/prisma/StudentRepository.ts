import 'server-only';
import { Prisma, type Student as PrismaStudent } from '@/generated/prisma/client';
import type { Student, StudentStatus } from '@/domain/entities';
import type {
  CreateStudentInput,
  IStudentRepository,
  PaginatedResult,
  StudentFilterQuery,
  UpdateStudentInput,
} from '@/domain/ports';
import { Money } from '@/lib/format/money';
import { prisma, type PrismaClientOrTx } from './client';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type StudentRowWithCreator = PrismaStudent & {
  creator?: { fullName: string } | null;
};

export function mapStudent(row: StudentRowWithCreator): Student {
  const totalFee = Money.fromPrisma(row.totalFee);
  const remainingBalance = Money.fromPrisma(row.remainingBalance);
  return {
    id: row.id,
    studentId: row.studentId,
    firstName: row.firstName,
    middleName: row.middleName,
    lastName: row.lastName,
    gender: row.gender,
    phone: row.phone,
    alternativePhone: row.alternativePhone,
    emergencyContact: row.emergencyContact,
    emergencyPhone: row.emergencyPhone,
    program: row.program,
    machineryCategory: row.machineryCategory,
    licenseType: row.licenseType,
    status: row.status,
    registeredAt: row.registeredAt.toISOString(),
    cocTransitionAt: row.cocTransitionAt ? row.cocTransitionAt.toISOString() : null,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdBy: row.createdBy,
    createdByName: row.creator?.fullName ?? null,
    totalFee,
    remainingBalance,
    verifiedPaidAmount: Money.zero(),
    pendingPaidAmount: Money.zero(),
    isOverpaid: false,
    overpaidAmount: Money.zero(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaStudentRepository implements IStudentRepository {
  constructor(private readonly db: PrismaClientOrTx = prisma) {}

  async findAll(): Promise<Student[]> {
    const rows = await this.db.student.findMany({
      include: { creator: { select: { fullName: true } } },
      orderBy: { registeredAt: 'desc' },
    });
    return rows.map(mapStudent);
  }

  async findAllByStatus(status: StudentStatus, category?: string): Promise<Student[]> {
    const where: Prisma.StudentWhereInput = { status };
    if (category && category.toUpperCase() !== 'ALL') {
      where.machineryCategory = {
        equals: category.trim(),
        mode: 'insensitive',
      };
    }
    const rows = await this.db.student.findMany({
      where,
      include: { creator: { select: { fullName: true } } },
      orderBy: { registeredAt: 'desc' },
    });
    return rows.map(mapStudent);
  }

  async findManyPaginated(query: StudentFilterQuery): Promise<PaginatedResult<Student>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const skip = (page - 1) * pageSize;

    const where: Prisma.StudentWhereInput = {};

    if (!query.status) {
      where.status = { not: 'ARCHIVED' };
    } else if (query.status !== 'ALL') {
      where.status = query.status;
    }

    if (query.category && query.category.toUpperCase() !== 'ALL') {
      where.machineryCategory = {
        equals: query.category.trim(),
        mode: 'insensitive',
      };
    }

    if (query.verificationStatus && query.verificationStatus !== 'ALL') {
      where.payments = {
        some: {
          verificationStatus: query.verificationStatus,
        },
      };
    }

    if (query.financialStatus === 'FULLY_PAID') {
      where.remainingBalance = { lte: new Prisma.Decimal('0.00') };
    } else if (query.financialStatus === 'UNPAID') {
      where.remainingBalance = { gt: new Prisma.Decimal('0.00') };
    }

    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { studentId: { contains: q, mode: 'insensitive' } },
        { firstName: { contains: q, mode: 'insensitive' } },
        { middleName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        {
          payments: {
            some: {
              OR: [
                { transactionNumber: { contains: q, mode: 'insensitive' } },
                { receiptNumber: { contains: q, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    let orderBy: Prisma.StudentOrderByWithRelationInput[] = [{ registeredAt: 'desc' }];
    switch (query.sort) {
      case 'registeredAt.asc':
        orderBy = [{ registeredAt: 'asc' }];
        break;
      case 'registeredAt.desc':
        orderBy = [{ registeredAt: 'desc' }];
        break;
      case 'name.asc':
        orderBy = [{ firstName: 'asc' }, { middleName: 'asc' }, { lastName: 'asc' }];
        break;
      case 'name.desc':
        orderBy = [{ firstName: 'desc' }, { middleName: 'desc' }, { lastName: 'desc' }];
        break;
      case 'balance.asc':
        orderBy = [{ remainingBalance: 'asc' }];
        break;
      case 'balance.desc':
        orderBy = [{ remainingBalance: 'desc' }];
        break;
      case 'status.asc':
        orderBy = [{ status: 'asc' }];
        break;
      case 'status.desc':
        orderBy = [{ status: 'desc' }];
        break;
    }

    const [total, rows] = await Promise.all([
      this.db.student.count({ where }),
      this.db.student.findMany({
        where,
        include: { creator: { select: { fullName: true } } },
        orderBy,
        skip,
        take: pageSize,
      }),
    ]);

    return {
      data: rows.map(mapStudent),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async findByIdOrCode(idOrCode: string): Promise<Student | null> {
    const trimmed = idOrCode.trim();
    const row = await this.db.student.findFirst({
      where: UUID_REGEX.test(trimmed)
        ? { id: trimmed }
        : { studentId: { equals: trimmed, mode: 'insensitive' } },
      include: { creator: { select: { fullName: true } } },
    });
    return row ? mapStudent(row) : null;
  }

  async findByIdsOrCodes(idsOrCodes: string[]): Promise<Student[]> {
    const uuids = idsOrCodes.filter((v) => UUID_REGEX.test(v.trim()));
    const codes = idsOrCodes.filter((v) => !UUID_REGEX.test(v.trim()));

    const orFilters: Prisma.StudentWhereInput[] = [];
    if (uuids.length > 0) {
      orFilters.push({ id: { in: uuids } });
    }
    if (codes.length > 0) {
      orFilters.push({ studentId: { in: codes } });
    }
    if (orFilters.length === 0) {
      return [];
    }

    const rows = await this.db.student.findMany({
      where: { OR: orFilters },
      include: { creator: { select: { fullName: true } } },
    });
    return rows.map(mapStudent);
  }

  async lockById(id: string): Promise<void> {
    await this.db.$queryRaw`SELECT id FROM students WHERE id = ${id}::uuid FOR UPDATE`;
  }

  async create(input: CreateStudentInput): Promise<Student> {
    const row = await this.db.student.create({
      data: {
        studentId: input.studentId,
        firstName: input.firstName.trim(),
        middleName: input.middleName.trim(),
        lastName: input.lastName.trim(),
        gender: input.gender.trim(),
        phone: input.phone.trim(),
        alternativePhone: input.alternativePhone?.trim() || null,
        emergencyContact: input.emergencyContact?.trim() || null,
        emergencyPhone: input.emergencyPhone?.trim() || null,
        program: input.program.trim(),
        machineryCategory: (input.machineryCategory ?? '').trim(),
        licenseType: input.licenseType.trim(),
        status: 'ACTIVE',
        totalFee: new Prisma.Decimal(input.totalFee),
        remainingBalance: new Prisma.Decimal(input.remainingBalance),
        createdBy: input.createdBy,
      },
      include: { creator: { select: { fullName: true } } },
    });
    return mapStudent(row);
  }

  async update(id: string, input: UpdateStudentInput): Promise<Student> {
    const row = await this.db.student.update({
      where: { id },
      data: {
        ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
        ...(input.middleName !== undefined ? { middleName: input.middleName } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
        ...(input.gender !== undefined ? { gender: input.gender } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.alternativePhone !== undefined
          ? { alternativePhone: input.alternativePhone }
          : {}),
        ...(input.emergencyContact !== undefined
          ? { emergencyContact: input.emergencyContact }
          : {}),
        ...(input.emergencyPhone !== undefined ? { emergencyPhone: input.emergencyPhone } : {}),
        ...(input.program !== undefined ? { program: input.program } : {}),
        ...(input.machineryCategory !== undefined
          ? { machineryCategory: input.machineryCategory }
          : {}),
        ...(input.licenseType !== undefined ? { licenseType: input.licenseType } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.cocTransitionAt !== undefined ? { cocTransitionAt: input.cocTransitionAt } : {}),
        ...(input.archivedAt !== undefined ? { archivedAt: input.archivedAt } : {}),
        ...(input.remainingBalance !== undefined
          ? { remainingBalance: new Prisma.Decimal(input.remainingBalance) }
          : {}),
      },
      include: { creator: { select: { fullName: true } } },
    });
    return mapStudent(row);
  }

  async archiveMany(ids: string[], archivedAt: Date = new Date()): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    const result = await this.db.student.updateMany({
      where: { id: { in: ids } },
      data: { status: 'ARCHIVED', archivedAt },
    });
    return result.count;
  }

  async deleteMany(ids: string[]): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }
    const result = await this.db.student.deleteMany({
      where: { id: { in: ids } },
    });
    return result.count;
  }
}
