import 'server-only';
import { toPublicUser, type User } from '@/domain/entities';
import { ValidationError } from '@/domain/errors/DomainError';
import { ROLE_PERMISSIONS, type PermissionCapability } from '@/domain/policies/AccessPolicy';
import { env } from '@/env';
import { PrismaAuditLogRepository } from '@/infrastructure/prisma/AuditLogRepository';
import { prisma } from '@/infrastructure/prisma/client';
import { PrismaUserRepository } from '@/infrastructure/prisma/UserRepository';
import {
  assertPasswordPolicy,
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from '@/infrastructure/security/password';
import {
  checkLoginIpRateLimit,
  checkLoginUsernameRateLimit,
  resetLoginRateLimits,
} from '@/infrastructure/security/rate-limit';
import {
  createSession,
  revokeAllUserSessions,
  revokeOtherUserSessions,
  revokeSession,
  sweepExpiredSessions,
} from '@/infrastructure/security/session';
import {
  AuthInvalidCredentialsError,
  AuthLockedError,
} from '@/lib/http/error-mapper';
import type { RequestAuditMeta } from '../shared/auditContext';

export interface LoginResult {
  user: User;
  capabilities: Readonly<Record<PermissionCapability, boolean>>;
  token: string;
  expiresAt: Date;
}

export async function loginWithPassword(params: {
  username: string;
  password: string;
  now?: Date;
  meta?: RequestAuditMeta;
}): Promise<LoginResult> {
  const now = params.now ?? new Date();
  const trimmedUsername = params.username.trim();
  const ip = params.meta?.ipAddress ?? 'unknown';

  const userRepo = new PrismaUserRepository(prisma);
  const auditRepo = new PrismaAuditLogRepository(prisma);

  const user = await userRepo.findByUsernameWithHash(trimmedUsername);

  // Check DB lockout before rate limiters if the user is already locked
  if (user?.lockedUntil) {
    const lockedUntilDate = new Date(user.lockedUntil);
    if (lockedUntilDate > now) {
      const retryAfterSeconds = Math.ceil((lockedUntilDate.getTime() - now.getTime()) / 1000);
      await auditRepo.append({
        userId: user.id,
        actorName: user.fullName,
        actionType: 'LOGIN_BLOCKED',
        entityAffected: 'AUTH',
        entityId: user.username,
        payload: { reason: 'ACCOUNT_LOCKED' },
        ipAddress: params.meta?.ipAddress ?? null,
        userAgent: params.meta?.userAgent ?? null,
        requestId: params.meta?.requestId ?? null,
      });
      throw new AuthLockedError(retryAfterSeconds);
    }
    await resetLoginRateLimits(ip, trimmedUsername);
  }

  await checkLoginIpRateLimit(ip);
  await checkLoginUsernameRateLimit(trimmedUsername);

  if (!user) {
    await verifyDummyPassword(params.password);
    await auditRepo.append({
      userId: null,
      actorName: trimmedUsername,
      actionType: 'LOGIN_FAILED',
      entityAffected: 'AUTH',
      entityId: trimmedUsername,
      payload: { reason: 'INVALID_CREDENTIALS' },
      ipAddress: params.meta?.ipAddress ?? null,
      userAgent: params.meta?.userAgent ?? null,
      requestId: params.meta?.requestId ?? null,
    });
    throw new AuthInvalidCredentialsError();
  }

  const passwordValid = await verifyPassword(user.passwordHash, params.password);

  if (!user.isActive || !passwordValid) {
    const nextFailed = user.failedLoginCount + 1;
    const shouldLock = nextFailed >= env.LOGIN_MAX_ATTEMPTS;
    const lockedUntil = shouldLock
      ? new Date(now.getTime() + env.LOGIN_LOCKOUT_MINUTES * 60_000)
      : null;

    await userRepo.update(user.id, {
      failedLoginCount: nextFailed,
      ...(lockedUntil ? { lockedUntil } : {}),
    });

    await auditRepo.append({
      userId: user.id,
      actorName: user.fullName,
      actionType: 'LOGIN_FAILED',
      entityAffected: 'AUTH',
      entityId: user.username,
      payload: {
        reason: !user.isActive ? 'INACTIVE_ACCOUNT' : 'INVALID_CREDENTIALS',
        failedLoginCount: nextFailed,
      },
      ipAddress: params.meta?.ipAddress ?? null,
      userAgent: params.meta?.userAgent ?? null,
      requestId: params.meta?.requestId ?? null,
    });

    throw new AuthInvalidCredentialsError();
  }

  // Success: reset failure counters, create session, audit, lazy sweep
  const updatedUser = await userRepo.update(user.id, {
    failedLoginCount: 0,
    lockedUntil: null,
    lastLoginAt: now,
  });

  const { token, expiresAt } = await createSession({
    userId: user.id,
    ipAddress: params.meta?.ipAddress ?? null,
    userAgent: params.meta?.userAgent ?? null,
  });

  await resetLoginRateLimits(ip, trimmedUsername);

  await auditRepo.append({
    userId: user.id,
    actorName: user.fullName,
    actionType: 'LOGIN_SUCCESS',
    entityAffected: 'AUTH',
    entityId: user.username,
    payload: { role: user.role },
    ipAddress: params.meta?.ipAddress ?? null,
    userAgent: params.meta?.userAgent ?? null,
    requestId: params.meta?.requestId ?? null,
  });

  await sweepExpiredSessions(now).catch(() => 0);

  return {
    user: toPublicUser(updatedUser),
    capabilities: ROLE_PERMISSIONS[updatedUser.role],
    token,
    expiresAt,
  };
}

export async function logoutSession(params: {
  sessionId: string;
  user: User;
  meta?: RequestAuditMeta;
}): Promise<void> {
  await revokeSession(params.sessionId);
  const auditRepo = new PrismaAuditLogRepository(prisma);
  await auditRepo.append({
    userId: params.user.id,
    actorName: params.user.fullName,
    actionType: 'LOGOUT',
    entityAffected: 'AUTH',
    entityId: params.user.username,
    payload: {},
    ipAddress: params.meta?.ipAddress ?? null,
    userAgent: params.meta?.userAgent ?? null,
    requestId: params.meta?.requestId ?? null,
  });
}

export async function logoutAllSessions(params: {
  user: User;
  meta?: RequestAuditMeta;
}): Promise<void> {
  await revokeAllUserSessions(params.user.id);
  const auditRepo = new PrismaAuditLogRepository(prisma);
  await auditRepo.append({
    userId: params.user.id,
    actorName: params.user.fullName,
    actionType: 'LOGOUT',
    entityAffected: 'AUTH',
    entityId: params.user.username,
    payload: { scope: 'ALL_SESSIONS' },
    ipAddress: params.meta?.ipAddress ?? null,
    userAgent: params.meta?.userAgent ?? null,
    requestId: params.meta?.requestId ?? null,
  });
}

export async function changeOwnPassword(params: {
  user: User;
  currentSessionId: string;
  currentPassword: string;
  newPassword: string;
  meta?: RequestAuditMeta;
}): Promise<void> {
  const userRepo = new PrismaUserRepository(prisma);
  const userWithHash = await userRepo.findByUsernameWithHash(params.user.username);
  if (!userWithHash) {
    throw new ValidationError('User account not found.');
  }

  const currentValid = await verifyPassword(userWithHash.passwordHash, params.currentPassword);
  if (!currentValid) {
    throw new ValidationError('Current password is incorrect.');
  }

  if (params.newPassword === params.currentPassword) {
    throw new ValidationError('New password must be different from your current password.');
  }

  assertPasswordPolicy(params.newPassword, params.user.username);

  const newHash = await hashPassword(params.newPassword);

  await prisma.$transaction(async (tx) => {
    const txUserRepo = new PrismaUserRepository(tx);
    const txAuditRepo = new PrismaAuditLogRepository(tx);

    await txUserRepo.update(params.user.id, {
      passwordHash: newHash,
      mustChangePassword: false,
    });

    await revokeOtherUserSessions(params.user.id, params.currentSessionId, tx);

    await txAuditRepo.append({
      userId: params.user.id,
      actorName: params.user.fullName,
      actionType: 'PASSWORD_CHANGED',
      entityAffected: 'USERS',
      entityId: params.user.username,
      payload: { otherSessionsRevoked: true },
      ipAddress: params.meta?.ipAddress ?? null,
      userAgent: params.meta?.userAgent ?? null,
      requestId: params.meta?.requestId ?? null,
    });
  });
}

