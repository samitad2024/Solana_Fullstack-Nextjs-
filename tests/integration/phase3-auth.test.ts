import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));
import { GET as meGet } from '@/app/api/v1/auth/me/route';
import { POST as loginPost } from '@/app/api/v1/auth/login/route';
import {
  changeOwnPassword,
  loginWithPassword,
  logoutAllSessions,
  logoutSession,
} from '@/application/use-cases/auth/AuthUseCases';
import { PrismaUserRepository } from '@/infrastructure/prisma/UserRepository';
import { hashPassword } from '@/infrastructure/security/password';
import {
  createSession,
  hashSessionToken,
  lookupActiveSession,
  sweepExpiredSessions,
} from '@/infrastructure/security/session';
import { AuthInvalidCredentialsError, AuthLockedError, mapErrorToResponse } from '@/lib/http/error-mapper';
import { prisma, truncateAllTables } from '../helpers/db';

const execFileAsync = promisify(execFile);

describe('§6 & §7 Authentication, Sessions, Bootstrap, and RBAC Boundaries', () => {
  const userRepo = new PrismaUserRepository(prisma);

  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('BE-6-01..07: bootstrap script creates single SUPER_ADMIN and refuses second run', async () => {
    const testDbUrl =
      process.env['DATABASE_URL'] ??
      'postgresql://solana:solana@localhost:5432/solana_machinery_test?schema=public';

    const secretPw = 'Str0ng!Bootstrap#2026';
    const envVars = {
      ...process.env,
      DATABASE_URL: testDbUrl,
      BOOTSTRAP_SUPER_ADMIN_USERNAME: 'rootadmin',
      BOOTSTRAP_SUPER_ADMIN_EMAIL: 'root@solana.local',
      BOOTSTRAP_SUPER_ADMIN_FULL_NAME: 'Root Super Admin',
      BOOTSTRAP_SUPER_ADMIN_PASSWORD: secretPw,
    };

    const first = await execFileAsync(
      'node',
      ['--conditions=react-server', '--import', 'tsx', 'scripts/bootstrap-super-admin.ts'],
      { env: envVars },
    );
    expect(first.stdout).toContain('rootadmin');
    expect(first.stdout).not.toContain(secretPw);

    const created = await prisma.user.findUnique({ where: { username: 'rootadmin' } });
    expect(created?.role).toBe('SUPER_ADMIN');
    expect(created?.isActive).toBe(true);
    expect(created?.mustChangePassword).toBe(true);
    expect(created?.passwordHash).toMatch(/^\$argon2id\$/);

    const bootstrapAudit = await prisma.auditLog.findFirst({
      where: { actionType: 'BOOTSTRAP_SUPER_ADMIN' },
    });
    expect(bootstrapAudit?.actorName).toBe('SYSTEM_BOOTSTRAP');
    expect(bootstrapAudit?.userId).toBeNull();

    // Second run must abort with exit code 1 and exact message
    await expect(
      execFileAsync(
        'node',
        ['--conditions=react-server', '--import', 'tsx', 'scripts/bootstrap-super-admin.ts'],
        { env: envVars },
      ),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining(
        'A Super Administrator already exists. Bootstrap can only run once. Use the application to manage accounts.',
      ),
    });
  }, 30_000);

  it('BE-6-10..20: login, constant error responses, lockout after 5 failures, and unlock after expiry', async () => {
    const pwHash = await hashPassword('ValidPass!2026#A');
    const user = await userRepo.create({
      username: 'OperatorOne',
      email: 'op1@solana.local',
      passwordHash: pwHash,
      fullName: 'Operator One',
      role: 'SUB_ADMIN',
      isActive: true,
    });
    const inactive = await userRepo.create({
      username: 'InactiveOp',
      email: 'inact@solana.local',
      passwordHash: pwHash,
      fullName: 'Inactive Op',
      role: 'SUB_ADMIN',
      isActive: false,
    });

    // Wrong password, unknown user, inactive account -> identical mapped 401 body
    const errBodies: string[] = [];
    for (const attempt of [
      () => loginWithPassword({ username: 'OperatorOne', password: 'WrongPassword!1', meta: { ipAddress: '10.0.0.1' } }),
      () => loginWithPassword({ username: 'NoSuchUser', password: 'WrongPassword!1', meta: { ipAddress: '10.0.0.2' } }),
      () => loginWithPassword({ username: inactive.username, password: 'ValidPass!2026#A', meta: { ipAddress: '10.0.0.3' } }),
    ]) {
      try {
        await attempt();
        throw new Error('Expected failure');
      } catch (err) {
        expect(err).toBeInstanceOf(AuthInvalidCredentialsError);
        const res = mapErrorToResponse(err, 'req-1');
        expect(res.status).toBe(401);
        errBodies.push(await res.text());
      }
    }
    expect(errBodies[0]).toBe(errBodies[1]);
    expect(errBodies[1]).toBe(errBodies[2]);
    expect(errBodies[0]).toBe('{"error":"Invalid username or password.","code":"AUTH_INVALID_CREDENTIALS"}');

    // Trigger 4 more failures for OperatorOne (total 5) -> 6th attempt even with valid password is locked (429)
    for (let i = 0; i < 4; i += 1) {
      await expect(
        loginWithPassword({
          username: 'operatorone',
          password: 'WrongPassword!1',
          meta: { ipAddress: `10.0.1.${i}` },
        }),
      ).rejects.toBeInstanceOf(AuthInvalidCredentialsError);
    }

    await expect(
      loginWithPassword({
        username: 'OperatorOne',
        password: 'ValidPass!2026#A',
        meta: { ipAddress: '10.0.1.9' },
      }),
    ).rejects.toBeInstanceOf(AuthLockedError);

    // Advance clock past 15 min lockout -> succeeds and resets counters
    const future = new Date(Date.now() + 16 * 60_000);
    const success = await loginWithPassword({
      username: '  operatorone  ',
      password: 'ValidPass!2026#A',
      now: future,
      meta: { ipAddress: '10.0.1.10' },
    });
    expect(success.user.id).toBe(user.id);
    expect(success.user.failedLoginCount).toBe(0);
    expect(success.token).toBeTruthy();

    // Token stored hashed in DB
    const dbSession = await prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(success.token) },
    });
    expect(dbSession).not.toBeNull();
    expect(dbSession?.tokenHash).not.toBe(success.token);
  });

  it('BE-6-30..45: session lifecycle, instant deactivation revocation, password change, and sweep', async () => {
    const pwHash = await hashPassword('InitialPass!2026#');
    const user = await userRepo.create({
      username: 'sub_session',
      email: 'subsess@solana.local',
      passwordHash: pwHash,
      fullName: 'Session Sub',
      role: 'SUB_ADMIN',
      isActive: true,
      mustChangePassword: true,
    });

    const s1 = await createSession({ userId: user.id });
    const s2 = await createSession({ userId: user.id });
    const s3 = await createSession({ userId: user.id });

    // Valid session lookup
    const active = await lookupActiveSession(s1.token);
    expect(active?.user.id).toBe(user.id);

    // Change password revokes s2 and s3, keeps s1, clears mustChangePassword
    await expect(
      changeOwnPassword({
        user,
        currentSessionId: s1.sessionId,
        currentPassword: 'WrongCurrent!2026',
        newPassword: 'UpdatedPass!2026#',
      }),
    ).rejects.toThrow('Current password is incorrect.');

    await expect(
      changeOwnPassword({
        user,
        currentSessionId: s1.sessionId,
        currentPassword: 'InitialPass!2026#',
        newPassword: 'InitialPass!2026#',
      }),
    ).rejects.toThrow('New password must be different from your current password.');

    await changeOwnPassword({
      user,
      currentSessionId: s1.sessionId,
      currentPassword: 'InitialPass!2026#',
      newPassword: 'UpdatedPass!2026#',
    });

    expect(await lookupActiveSession(s1.token)).not.toBeNull();
    expect(await lookupActiveSession(s2.token)).toBeNull();
    expect(await lookupActiveSession(s3.token)).toBeNull();

    // Deactivating user kills s1 on the very next check (BE-6-36)
    await userRepo.update(user.id, { isActive: false, deactivatedAt: new Date() });
    expect(await lookupActiveSession(s1.token)).toBeNull();

    // Logout & logoutAll
    await userRepo.update(user.id, { isActive: true, deactivatedAt: null });
    const s4 = await createSession({ userId: user.id });
    await logoutSession({ sessionId: s4.sessionId, user });
    expect(await lookupActiveSession(s4.token)).toBeNull();

    const s5 = await createSession({ userId: user.id });
    await logoutAllSessions({ user });
    expect(await lookupActiveSession(s5.token)).toBeNull();

    // Idle timeout > 120 minutes
    const s6 = await createSession({ userId: user.id });
    const afterIdle = new Date(Date.now() + 121 * 60_000);
    expect(await lookupActiveSession(s6.token, afterIdle)).toBeNull();

    // Sweep deletes sessions expired > 30 days ago
    await prisma.session.create({
      data: {
        tokenHash: hashSessionToken('old-expired-token-1234567890'),
        userId: user.id,
        expiresAt: new Date(Date.now() - 35 * 86_400_000),
      },
    });
    const swept = await sweepExpiredSessions();
    expect(swept).toBe(1);
  });

  it('BE-7-01..03 & BE-7-12: legacy header impersonation and bearer tokens are rejected with 401 and no secrets leak', async () => {
    const pwHash = await hashPassword('SuperPass!2026#');
    const superUser = await userRepo.create({
      username: 'super_hdr',
      email: 'superhdr@solana.local',
      passwordHash: pwHash,
      fullName: 'Super Hdr',
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    const req = new NextRequest('http://localhost:3000/api/v1/auth/me', {
      method: 'GET',
      headers: {
        'x-user-id': superUser.id,
        'x-user-role': 'SUPER_ADMIN',
        authorization: 'Bearer token-super_hdr',
      },
    });

    const res = await meGet(req);
    expect(res.status).toBe(401);

    // Login route never leaks passwordHash
    const loginReq = new NextRequest('http://localhost:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ username: 'super_hdr', password: 'SuperPass!2026#' }),
    });
    const loginRes = await loginPost(loginReq);
    expect(loginRes.status).toBe(200);
    const bodyText = await loginRes.text();
    expect(bodyText).not.toContain('passwordHash');
    expect(bodyText).not.toContain('$argon2');
    expect(bodyText).not.toContain('tokenHash');
  });
});
