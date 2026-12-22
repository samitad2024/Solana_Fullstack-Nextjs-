import 'server-only';
import { assertPermission, type PermissionCapability } from '@/domain/policies/AccessPolicy';
import type { ActiveSession } from '@/infrastructure/security/session';
import { requireUser } from './require-user';

export async function requireCapability(
  capability: PermissionCapability,
  customMessage?: string,
): Promise<ActiveSession> {
  const session = await requireUser();
  assertPermission(session.user, capability, customMessage);
  return session;
}

