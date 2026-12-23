import 'server-only';
import { cache } from 'react';
import { io } from 'next/cache';
import { cookies } from 'next/headers';
import { env } from '@/env';
import { lookupActiveSession, type ActiveSession } from '@/infrastructure/security/session';

export const getSession = cache(async (): Promise<ActiveSession | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  await io();
  return lookupActiveSession(token);
});
