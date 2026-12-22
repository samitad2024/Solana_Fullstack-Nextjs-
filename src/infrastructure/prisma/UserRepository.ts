import 'server-only';
import type { User as PrismaUser } from '@/generated/prisma/client';
import type { User, UserWithPasswordHash } from '@/domain/entities';
import { toPublicUser } from '@/domain/entities';
import type {
  CreateUserInput,
  IUserRepository,
  UpdateUserInput,
} from '@/domain/ports';
import { prisma, type PrismaClientOrTx } from './client';

function mapUserWithHash(row: PrismaUser): UserWithPasswordHash {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.passwordHash,
    fullName: row.fullName,
    role: row.role,
    isActive: row.isActive,
    mustChangePassword: row.mustChangePassword,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    failedLoginCount: row.failedLoginCount,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    createdByUserId: row.createdByUserId,
    deactivatedAt: row.deactivatedAt ? row.deactivatedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapUser(row: PrismaUser): User {
  return toPublicUser(mapUserWithHash(row));
}

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly db: PrismaClientOrTx = prisma) { }

  async findAll(): Promise<User[]> {
    const rows = await this.db.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(mapUser);
  }

  async findSubAdmins(): Promise<User[]> {
    const rows = await this.db.user.findMany({
      where: { role: 'SUB_ADMIN' },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapUser);
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.db.user.findUnique({ where: { id } });
    return row ? mapUser(row) : null;
  }

  async findByUsernameWithHash(username: string): Promise<UserWithPasswordHash | null> {
    const row = await this.db.user.findFirst({
      where: {
        username: {
          equals: username.trim(),
          mode: 'insensitive',
        },
      },
    });
    return row ? mapUserWithHash(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.db.user.findFirst({
      where: {
        email: {
          equals: email.trim(),
          mode: 'insensitive',
        },
      },
    });
    return row ? mapUser(row) : null;
  }

  async countActiveSubAdmins(): Promise<number> {
    return this.db.user.count({
      where: { role: 'SUB_ADMIN', isActive: true },
    });
  }

  async hasAuthoredRecords(userId: string): Promise<boolean> {
    const [studentCount, paymentCount, proofCount, auditCount] = await Promise.all([
      this.db.student.count({ where: { createdBy: userId } }),
      this.db.payment.count({ where: { recordedBy: userId } }),
      this.db.paymentProof.count({ where: { uploadedBy: userId } }),
      this.db.auditLog.count({ where: { userId } }),
    ]);
    return studentCount + paymentCount + proofCount + auditCount > 0;
  }

  async create(input: CreateUserInput): Promise<User> {
    const row = await this.db.user.create({
      data: {
        username: input.username.trim(),
        email: input.email.trim(),
        passwordHash: input.passwordHash,
        fullName: input.fullName.trim(),
        role: input.role,
        isActive: input.isActive ?? true,
        mustChangePassword: input.mustChangePassword ?? false,
        createdByUserId: input.createdByUserId ?? null,
      },
    });
    return mapUser(row);
  }

  async update(id: string, input: UpdateUserInput): Promise<User> {
    const row = await this.db.user.update({
      where: { id },
      data: {
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.deactivatedAt !== undefined ? { deactivatedAt: input.deactivatedAt } : {}),
        ...(input.mustChangePassword !== undefined
          ? { mustChangePassword: input.mustChangePassword }
          : {}),
        ...(input.passwordHash !== undefined ? { passwordHash: input.passwordHash } : {}),
        ...(input.lastLoginAt !== undefined ? { lastLoginAt: input.lastLoginAt } : {}),
        ...(input.failedLoginCount !== undefined
          ? { failedLoginCount: input.failedLoginCount }
          : {}),
        ...(input.lockedUntil !== undefined ? { lockedUntil: input.lockedUntil } : {}),
      },
    });
    return mapUser(row);
  }

  async deleteHard(id: string): Promise<void> {
    await this.db.user.delete({ where: { id } });
  }
}

