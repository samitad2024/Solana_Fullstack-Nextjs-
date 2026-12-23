import 'server-only';
import type { User } from '@/domain/entities';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import type { ITransactionManager } from '@/domain/ports';
import { env } from '@/env';
import {
  generateTemporaryPassword,
  hashPassword,
} from '@/infrastructure/security/password';
import { revokeAllUserSessions } from '@/infrastructure/security/session';
import type { CreateSubAdminDTO } from '../../dtos';
import { isPrismaUniqueViolation, type RequestAuditMeta } from '../shared/auditContext';

export interface CreateSubAdminResult {
  user: User;
  temporaryPassword: string;
}

export class ManageSubAdminUseCase {
  constructor(private readonly txManager: ITransactionManager) { }

  public async create(
    data: CreateSubAdminDTO,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<CreateSubAdminResult> {
    assertSuperAdmin(actor);

    const temporaryPassword = generateTemporaryPassword(24);
    const passwordHash = await hashPassword(temporaryPassword);

    try {
      const user = await this.txManager.runInTransaction(async (ctx) => {
        const activeCount = await ctx.userRepo.countActiveSubAdmins();
        if (activeCount >= env.MAX_SUB_ADMINS) {
          throw new ConflictError(
            `Sub-admin limit of ${env.MAX_SUB_ADMINS} reached. Deactivate an existing sub-admin first.`,
          );
        }

        const existingUsername = await ctx.userRepo.findByUsernameWithHash(data.username);
        if (existingUsername) {
          throw new ConflictError(`Username "${data.username.trim()}" is already taken.`);
        }

        const existingEmail = await ctx.userRepo.findByEmail(data.email);
        if (existingEmail) {
          throw new ConflictError(`Email "${data.email.trim()}" is already registered.`);
        }

        const created = await ctx.userRepo.create({
          username: data.username.trim(),
          email: data.email.trim(),
          passwordHash,
          fullName: data.fullName.trim(),
          role: 'SUB_ADMIN',
          isActive: true,
          mustChangePassword: true,
          createdByUserId: actor.id,
        });

        await ctx.auditLogRepo.append({
          userId: actor.id,
          actorName: actor.fullName,
          actionType: 'CREATE_SUB_ADMIN',
          entityAffected: 'USERS',
          entityId: created.username,
          payload: {
            createdUserId: created.id,
            username: created.username,
            role: 'SUB_ADMIN',
          },
          ipAddress: meta?.ipAddress ?? null,
          userAgent: meta?.userAgent ?? null,
          requestId: meta?.requestId ?? null,
        });

        return created;
      });

      return { user, temporaryPassword };
    } catch (err) {
      if (isPrismaUniqueViolation(err)) {
        throw new ConflictError('Username or email is already registered.');
      }
      throw err;
    }
  }

  public async deactivate(
    targetUserId: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<User> {
    assertSuperAdmin(actor);

    if (targetUserId === actor.id) {
      throw new ValidationError('The Super Administrator account cannot be deactivated or removed.');
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const target = await ctx.userRepo.findById(targetUserId);
      if (!target) {
        throw new NotFoundError(`User ${targetUserId} not found.`);
      }

      const now = new Date();
      const updated = await ctx.userRepo.update(target.id, {
        isActive: false,
        deactivatedAt: now,
      });

      // Instant session revocation in the same transaction
      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'DEACTIVATE_SUB_ADMIN',
        entityAffected: 'USERS',
        entityId: target.username,
        payload: { targetUserId: target.id },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      await revokeAllUserSessions(target.id);
      return updated;
    });
  }

  public async reactivate(
    targetUserId: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<User> {
    assertSuperAdmin(actor);

    return this.txManager.runInTransaction(async (ctx) => {
      const target = await ctx.userRepo.findById(targetUserId);
      if (!target) {
        throw new NotFoundError(`User ${targetUserId} not found.`);
      }

      if (!target.isActive && target.role === 'SUB_ADMIN') {
        const activeCount = await ctx.userRepo.countActiveSubAdmins();
        if (activeCount >= env.MAX_SUB_ADMINS) {
          throw new ConflictError(
            `Sub-admin limit of ${env.MAX_SUB_ADMINS} reached. Deactivate an existing sub-admin first.`,
          );
        }
      }

      const updated = await ctx.userRepo.update(target.id, {
        isActive: true,
        deactivatedAt: null,
        failedLoginCount: 0,
        lockedUntil: null,
      });

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'REACTIVATE_SUB_ADMIN',
        entityAffected: 'USERS',
        entityId: target.username,
        payload: { targetUserId: target.id },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return updated;
    });
  }

  public async resetPassword(
    targetUserId: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<CreateSubAdminResult> {
    assertSuperAdmin(actor);

    const temporaryPassword = generateTemporaryPassword(24);
    const passwordHash = await hashPassword(temporaryPassword);

    const user = await this.txManager.runInTransaction(async (ctx) => {
      const target = await ctx.userRepo.findById(targetUserId);
      if (!target) {
        throw new NotFoundError(`User ${targetUserId} not found.`);
      }

      const updated = await ctx.userRepo.update(target.id, {
        passwordHash,
        mustChangePassword: true,
      });

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'RESET_SUB_ADMIN_PASSWORD',
        entityAffected: 'USERS',
        entityId: target.username,
        payload: { targetUserId: target.id },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return updated;
    });

    await revokeAllUserSessions(user.id);
    return { user, temporaryPassword };
  }

  public async remove(
    targetUserId: string,
    actor: User,
    meta?: RequestAuditMeta,
  ): Promise<{ mode: 'hard' | 'soft' }> {
    assertSuperAdmin(actor);

    if (targetUserId === actor.id) {
      throw new ValidationError('The Super Administrator account cannot be deactivated or removed.');
    }

    return this.txManager.runInTransaction(async (ctx) => {
      const target = await ctx.userRepo.findById(targetUserId);
      if (!target) {
        throw new NotFoundError(`User ${targetUserId} not found.`);
      }

      await revokeAllUserSessions(target.id);
      const hasRecords = await ctx.userRepo.hasAuthoredRecords(target.id);

      if (hasRecords) {
        await ctx.userRepo.update(target.id, {
          isActive: false,
          deactivatedAt: new Date(),
        });
      } else {
        await ctx.userRepo.deleteHard(target.id);
      }

      await ctx.auditLogRepo.append({
        userId: actor.id,
        actorName: actor.fullName,
        actionType: 'DELETE_SUB_ADMIN',
        entityAffected: 'USERS',
        entityId: target.username,
        payload: {
          targetUserId: target.id,
          mode: hasRecords ? 'soft_deactivated' : 'hard_deleted',
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
        requestId: meta?.requestId ?? null,
      });

      return { mode: hasRecords ? 'soft' : 'hard' };
    });
  }
}

