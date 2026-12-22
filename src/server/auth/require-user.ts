import 'server-only';
import type { ActiveSession } from '@/infrastructure/security/session';
import { UnauthenticatedError } from '@/lib/http/error-mapper';
import { getSession } from './get-session';

export interface RequireUserOptions {
  allowMustChangePassword?: boolean;
}

export async function requireUser(options?: RequireUserOptions): Promise<ActiveSession> {
  const session = await getSession();
  if (!session) {
    throw new UnauthenticatedError('Authentication required.', 'AUTH_REQUIRED');
  }
  if (session.user.mustChangePassword && !options?.allowMustChangePassword) {
    throw new UnauthenticatedError(
      'Password change required before accessing this resource.',
      'AUTH_PASSWORD_CHANGE_REQUIRED',
    );
  }
  return session;
}

