import 'server-only';
import type { User } from '@/domain/entities';
import type { RequestAuditMeta } from '@/application/use-cases/shared/auditContext';
import { AuthorizationError } from '@/domain/errors/DomainError';
import type { AppContainer } from '@/infrastructure/container';
import { verifyPassword } from '@/infrastructure/security/password';
import {
  checkPermanentDeleteRateLimit,
  resetPermanentDeleteRateLimit,
} from '@/infrastructure/security/rate-limit';

export async function verifySuperAdminReAuth(
  container: AppContainer,
  actor: User,
  password: string,
  meta?: RequestAuditMeta,
  targetIds?: string[],
): Promise<void> {
  await checkPermanentDeleteRateLimit(actor.id);

  const userWithHash = await container.userRepo.findByUsernameWithHash(actor.username);
  if (!userWithHash || !userWithHash.isActive || userWithHash.role !== 'SUPER_ADMIN') {
    throw new AuthorizationError(
      'Access Denied: Only an active Super Admin can permanently delete trainee records.',
    );
  }

  const valid = await verifyPassword(userWithHash.passwordHash, password);
  if (!valid) {
    await container.auditLogRepo.append({
      userId: actor.id,
      actorName: actor.fullName,
      actionType: 'PERMANENT_DELETE_AUTH_FAILED',
      entityAffected: 'STUDENTS',
      entityId: targetIds && targetIds.length === 1 ? targetIds[0]! : 'BATCH',
      payload: {
        attemptedCount: targetIds?.length ?? 0,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      requestId: meta?.requestId ?? null,
    });
    throw new AuthorizationError('Incorrect password. Permanent deletion aborted.');
  }

  await resetPermanentDeleteRateLimit(actor.id);
}
