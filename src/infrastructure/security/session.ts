import 'server-only';
import crypto from 'node:crypto';
import type { User } from '@/domain/entities';
import { toPublicUser } from '@/domain/entities';
import { env } from '@/env';
import { prisma, type PrismaClientOrTx } from '@/infrastructure/prisma/client';

export interface ActiveSession {
  sessionId: string;
  user: User;
  needsTouch?: boolean;
}

export async function touchSessionLastSeen(
  sessionId: string,
  now: Date = new Date(),
  db: PrismaClientOrTx = prisma,
): Promise<void> {
  await db.session.update({
    where: { id: sessionId },
    data: { lastSeenAt: now },
  });
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export async function createSession(
  params: {
    userId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  db: PrismaClientOrTx = prisma,
): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.SESSION_TTL_HOURS * 3_600_000);

  const row = await db.session.create({
    data: {
      tokenHash,
      userId: params.userId,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 255) : null,
      lastSeenAt: now,
      expiresAt,
    },
  });

  return { token, sessionId: row.id, expiresAt };
}

export async function lookupActiveSession(
  token: string,
  now: Date = new Date(),
  db: PrismaClientOrTx = prisma,
  options?: { deferTouch?: boolean },
): Promise<ActiveSession | null> {
  if (!token || token.length < 16) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const row = await db.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!row) return null;
  if (row.revokedAt !== null) return null;
  if (row.expiresAt <= now) return null;

  const idleLimitMs = env.SESSION_IDLE_TIMEOUT_MINUTES * 60_000;
  if (now.getTime() - row.lastSeenAt.getTime() > idleLimitMs) {
    return null;
  }

  if (!row.user.isActive) {
    return null;
  }

  // Throttle lastSeenAt updates to at most once per minute per session (BE-6-39)
  const needsTouch = now.getTime() - row.lastSeenAt.getTime() >= 60_000;
  if (needsTouch && !options?.deferTouch) {
    await touchSessionLastSeen(row.id, now, db);
  }

  const publicUser = toPublicUser({
    id: row.user.id,
    username: row.user.username,
    email: row.user.email,
    fullName: row.user.fullName,
    role: row.user.role,
    isActive: row.user.isActive,
    mustChangePassword: row.user.mustChangePassword,
    lastLoginAt: row.user.lastLoginAt ? row.user.lastLoginAt.toISOString() : null,
    failedLoginCount: row.user.failedLoginCount,
    lockedUntil: row.user.lockedUntil ? row.user.lockedUntil.toISOString() : null,
    createdByUserId: row.user.createdByUserId,
    deactivatedAt: row.user.deactivatedAt ? row.user.deactivatedAt.toISOString() : null,
    createdAt: row.user.createdAt.toISOString(),
    updatedAt: row.user.updatedAt.toISOString(),
  });

  return {
    sessionId: row.id,
    user: publicUser,
    ...(options?.deferTouch && needsTouch ? { needsTouch: true } : {}),
  };
}

export async function revokeSession(
  sessionId: string,
  db: PrismaClientOrTx = prisma,
): Promise<void> {
  await db.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(
  userId: string,
  db: PrismaClientOrTx = prisma,
): Promise<void> {
  await db.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeOtherUserSessions(
  userId: string,
  keepSessionId: string,
  db: PrismaClientOrTx = prisma,
): Promise<void> {
  await db.session.updateMany({
    where: {
      userId,
      id: { not: keepSessionId },
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

export async function sweepExpiredSessions(
  now: Date = new Date(),
  db: PrismaClientOrTx = prisma,
): Promise<number> {
  const cutoff = new Date(now.getTime() - 30 * 86_400_000);
  const res = await db.session.deleteMany({
    where: {
      expiresAt: { lt: cutoff },
    },
  });
  return res.count;
}

