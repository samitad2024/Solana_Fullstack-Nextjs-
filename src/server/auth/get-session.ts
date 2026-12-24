import 'server-only';
import { cache } from 'react';
import { io } from 'next/cache';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { env } from '@/env';
import {
  lookupActiveSession,
  touchSessionLastSeen,
  type ActiveSession,
} from '@/infrastructure/security/session';

export const getSession = cache(async (): Promise<ActiveSession | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  await io();
  const session = await lookupActiveSession(token, new Date(), undefined, { deferTouch: true });
  if (session?.needsTouch) {
    const { sessionId } = session;
    after(async () => {
      try {
        await touchSessionLastSeen(sessionId);
      } catch (err) {
        console.error('[session-touch]', err);
      }
    });
  }
  return session;
});
