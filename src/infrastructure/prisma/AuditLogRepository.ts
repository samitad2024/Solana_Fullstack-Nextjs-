import 'server-only';
import { Prisma, type AuditLog as PrismaAuditLog } from '@/generated/prisma/client';
import type { AuditLog } from '@/domain/entities';
import type {
  AppendAuditLogInput,
  AuditLogFilterQuery,
  IAuditLogRepository,
  PaginatedResult,
} from '@/domain/ports';
import { prisma, type PrismaClientOrTx } from './client';

function mapAuditLog(row: PrismaAuditLog & { user?: { fullName: string } | null }): AuditLog {
  return {
    id: row.id,
    userId: row.userId,
    actorName: row.actorName ?? row.user?.fullName ?? null,
    actionType: row.actionType,
    entityAffected: row.entityAffected,
    entityId: row.entityId,
    payload: row.payload,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    requestId: row.requestId,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaAuditLogRepository implements IAuditLogRepository {
  constructor(private readonly db: PrismaClientOrTx = prisma) { }

  async findAll(): Promise<AuditLog[]> {
    const rows = await this.db.auditLog.findMany({
      include: { user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapAuditLog);
  }

  async findManyPaginated(query: AuditLogFilterQuery): Promise<PaginatedResult<AuditLog>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const skip = (page - 1) * pageSize;

    const where: Prisma.AuditLogWhereInput = {};
    if (query.actionType && query.actionType !== 'ALL') {
      where.actionType = query.actionType;
    }
    if (query.entityAffected && query.entityAffected !== 'ALL') {
      where.entityAffected = query.entityAffected;
    }
    if (query.userId) {
      where.userId = query.userId;
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59Z`) } : {}),
      };
    }

    const [total, rows] = await Promise.all([
      this.db.auditLog.count({ where }),
      this.db.auditLog.findMany({
        where,
        include: { user: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]);

    return {
      data: rows.map(mapAuditLog),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async append(entry: AppendAuditLogInput): Promise<AuditLog> {
    const row = await this.db.auditLog.create({
      data: {
        userId: entry.userId ?? null,
        actorName: entry.actorName ?? null,
        actionType: entry.actionType,
        entityAffected: entry.entityAffected,
        entityId: entry.entityId,
        payload:
          entry.payload !== undefined
            ? (entry.payload as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
        requestId: entry.requestId ?? null,
      },
      include: { user: { select: { fullName: true } } },
    });
    return mapAuditLog(row);
  }
}

