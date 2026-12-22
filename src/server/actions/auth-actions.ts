'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { changePasswordSchema, loginSchema } from '@/application/schemas';
import {
  changeOwnPassword,
  loginWithPassword,
  logoutSession,
} from '@/application/use-cases/auth/AuthUseCases';
import { env } from '@/env';
import {
  AuthInvalidCredentialsError,
  AuthLockedError,
} from '@/lib/http/error-mapper';
import { RateLimitExceededError } from '@/infrastructure/security/rate-limit';
import { getSession } from '@/server/auth/get-session';

export interface AuthActionState {
  error?: string;
  fields?: Record<string, string>;
  lockedMinutes?: number;
}

async function getActionMeta() {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for');
  return {
    ipAddress: forwarded?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '127.0.0.1',
    userAgent: hdrs.get('user-agent')?.slice(0, 255) ?? null,
    requestId: hdrs.get('x-request-id') ?? null,
  };
}

function sanitizeNextPath(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return '/';
  }
  return trimmed;
}

export async function loginAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const rawUsername = String(formData.get('username') ?? '');
  const rawPassword = String(formData.get('password') ?? '');
  const nextPath = sanitizeNextPath(formData.get('next'));

  const parsed = loginSchema.safeParse({
    username: rawUsername,
    password: rawPassword,
  });

  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? '_form');
      if (!fields[k]) fields[k] = issue.message;
    }
    return {
      error: parsed.error.issues[0]?.message ?? 'Please enter username and password.',
      fields,
    };
  }

  let mustChange = false;
  try {
    const meta = await getActionMeta();
    const result = await loginWithPassword({
      username: parsed.data.username,
      password: parsed.data.password,
      meta,
    });

    const cookieStore = await cookies();
    cookieStore.set(env.SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: env.SESSION_TTL_HOURS * 3600,
    });
    mustChange = result.user.mustChangePassword;
  } catch (err) {
    if (err instanceof AuthInvalidCredentialsError) {
      return { error: err.message };
    }
    if (err instanceof AuthLockedError || err instanceof RateLimitExceededError) {
      return {
        error: err.message,
        lockedMinutes: Math.max(1, Math.ceil(err.retryAfterSeconds / 60)),
      };
    }
    return { error: 'Unable to sign in right now. Please try again.' };
  }

  redirect(mustChange ? '/change-password' : nextPath);
}

export async function changePasswordAction(
  _prevState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }

  const parsed = changePasswordSchema.safeParse({
    currentPassword: String(formData.get('currentPassword') ?? ''),
    newPassword: String(formData.get('newPassword') ?? ''),
    confirmPassword: String(formData.get('confirmPassword') ?? ''),
  });

  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const k = String(issue.path[0] ?? '_form');
      if (!fields[k]) fields[k] = issue.message;
    }
    return {
      error: parsed.error.issues[0]?.message ?? 'Validation error.',
      fields,
    };
  }

  try {
    const meta = await getActionMeta();
    await changeOwnPassword({
      user: session.user,
      currentSessionId: session.sessionId,
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      meta,
    });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Unable to update password.',
    };
  }

  redirect('/');
}

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  if (session) {
    const meta = await getActionMeta();
    await logoutSession({ sessionId: session.sessionId, user: session.user, meta });
  }
  const cookieStore = await cookies();
  cookieStore.set(env.SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  redirect('/login');
}

