import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGet } from '@/app/api/health/route';
import { GET as auditLogsGet } from '@/app/api/v1/admin/audit-logs/route';
import {
  DELETE as subAdminDelete,
  PATCH as subAdminPatch,
} from '@/app/api/v1/admin/sub-admins/[id]/route';
import { GET as subAdminsGet, POST as subAdminsPost } from '@/app/api/v1/admin/sub-admins/route';
import { PATCH as paymentRejectPatch } from '@/app/api/v1/payments/[id]/reject/route';
import { PATCH as paymentVerifyPatch } from '@/app/api/v1/payments/[id]/verify/route';
import { GET as paymentsGet, POST as paymentsPost } from '@/app/api/v1/payments/route';
import { GET as cocReportGet } from '@/app/api/v1/reports/coc-ready/route';
import { GET as financialReportGet } from '@/app/api/v1/reports/financial/route';
import { GET as analyticsGet } from '@/app/api/v1/analytics/route';
import { GET as statsGet } from '@/app/api/v1/stats/route';
import { GET as studentByIdGet, PATCH as studentByIdPatch } from '@/app/api/v1/students/[id]/route';
import { PATCH as studentStatusPatch } from '@/app/api/v1/students/[id]/status/route';
import { POST as studentsPurgePost } from '@/app/api/v1/students/purge/route';
import { GET as studentsGet, POST as studentsPost } from '@/app/api/v1/students/route';
import { createSession } from '@/infrastructure/security/session';
import { prisma, truncateAllTables } from '../helpers/db';
import { seedTestActors, type TestActors } from '../helpers/factories';

let activeCookieToken: string | undefined;

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === 'solana_session' && activeCookieToken ? { value: activeCookieToken } : undefined,
  }),
}));

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  const init: { method: string; headers: Record<string, string>; body?: string } = {
    method,
    headers: {
      origin: 'http://localhost:3000',
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
  };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  return new NextRequest(url, init);
}

describe('§7–§12 API Surface Integration', () => {
  let actors: TestActors;
  let superToken: string;
  let subAToken: string;
  let subBToken: string;

  beforeEach(async () => {
    await truncateAllTables();
    actors = await seedTestActors();
    superToken = (await createSession({ userId: actors.superAdmin.id })).token;
    subAToken = (await createSession({ userId: actors.subAdminA.id })).token;
    subBToken = (await createSession({ userId: actors.subAdminB.id })).token;
    activeCookieToken = undefined;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('BE-7-04/05/10 & health: unauthenticated 401, foreign origin 403, health 200', async () => {
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({ status: 'ok', db: 'up' });

    // Unauthenticated
    expect(
      (await studentsGet(makeReq('http://localhost:3000/api/v1/students', 'GET'))).status,
    ).toBe(401);
    expect(
      (await studentsPost(makeReq('http://localhost:3000/api/v1/students', 'POST', {}))).status,
    ).toBe(401);
    expect(
      (await paymentsGet(makeReq('http://localhost:3000/api/v1/payments', 'GET'))).status,
    ).toBe(401);
    expect((await statsGet(makeReq('http://localhost:3000/api/v1/stats', 'GET'))).status).toBe(401);

    // Foreign Origin -> 403
    activeCookieToken = superToken;
    const csrfRes = await studentsPost(
      makeReq(
        'http://localhost:3000/api/v1/students',
        'POST',
        {},
        { origin: 'https://evil.example.com' },
      ),
    );
    expect(csrfRes.status).toBe(403);
  });

  it('§8 & §9: Students & Payments APIs enforce RBAC, strict schemas, role-scoping, and decimal strings', async () => {
    activeCookieToken = subAToken;

    // Unknown extra field rejected by .strict()
    const badStrict = await studentsPost(
      makeReq('http://localhost:3000/api/v1/students', 'POST', {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '0912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000',
        extraHackerField: true,
      }),
    );
    expect(badStrict.status).toBe(400);

    // Valid student creation
    const createRes = await studentsPost(
      makeReq('http://localhost:3000/api/v1/students', 'POST', {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '0912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000',
      }),
    );
    expect(createRes.status).toBe(201);
    const { student } = (await createRes.json()) as { student: { id: string; studentId: string } };

    // GET by UUID and by code
    expect(
      (
        await studentByIdGet(
          makeReq(`http://localhost:3000/api/v1/students/${student.id}`, 'GET'),
          {
            params: Promise.resolve({ id: student.id }),
          },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await studentByIdGet(
          makeReq(`http://localhost:3000/api/v1/students/${student.studentId}`, 'GET'),
          { params: Promise.resolve({ id: student.studentId }) },
        )
      ).status,
    ).toBe(200);

    // PATCH student details
    const patchRes = await studentByIdPatch(
      makeReq(`http://localhost:3000/api/v1/students/${student.id}`, 'PATCH', {
        phone: '0911223344',
      }),
      { params: Promise.resolve({ id: student.id }) },
    );
    expect(patchRes.status).toBe(200);

    // Record payment as subAdminA
    const payRes = await paymentsPost(
      makeReq('http://localhost:3000/api/v1/payments', 'POST', {
        studentId: student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '50000',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'TELEBIRR',
        transactionNumber: 'TX-API-1',
      }),
    );
    expect(payRes.status).toBe(201);
    const { payment } = (await payRes.json()) as {
      payment: { id: string; paidAmount: string };
    };
    expect(typeof payment.paidAmount).toBe('string');
    expect(payment.paidAmount).toBe('50000.00');

    // subAdminB sees 0 of subAdminA's payments (BE-7-13)
    activeCookieToken = subBToken;
    const subBPayments = await (
      await paymentsGet(makeReq('http://localhost:3000/api/v1/payments', 'GET'))
    ).json();
    expect(subBPayments.total).toBe(0);

    // subAdminA cannot verify, reject, change status, or purge (403)
    activeCookieToken = subAToken;
    expect(
      (
        await paymentVerifyPatch(
          makeReq(`http://localhost:3000/api/v1/payments/${payment.id}/verify`, 'PATCH'),
          { params: Promise.resolve({ id: payment.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await paymentRejectPatch(
          makeReq(`http://localhost:3000/api/v1/payments/${payment.id}/reject`, 'PATCH', {
            reason: 'Invalid slip',
          }),
          { params: Promise.resolve({ id: payment.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await studentStatusPatch(
          makeReq(`http://localhost:3000/api/v1/students/${student.id}/status`, 'PATCH', {
            status: 'COC_READY',
          }),
          { params: Promise.resolve({ id: student.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await studentsPurgePost(
          makeReq('http://localhost:3000/api/v1/students/purge', 'POST', {
            studentIds: [student.id],
            confirmation: 'PURGE',
          }),
        )
      ).status,
    ).toBe(403);

    // SuperAdmin verifies, moves to COC_READY, and purges
    activeCookieToken = superToken;
    const verifyRes = await paymentVerifyPatch(
      makeReq(`http://localhost:3000/api/v1/payments/${payment.id}/verify`, 'PATCH'),
      { params: Promise.resolve({ id: payment.id }) },
    );
    expect(verifyRes.status).toBe(200);
    // Second verify -> 422
    expect(
      (
        await paymentVerifyPatch(
          makeReq(`http://localhost:3000/api/v1/payments/${payment.id}/verify`, 'PATCH'),
          { params: Promise.resolve({ id: payment.id }) },
        )
      ).status,
    ).toBe(422);

    expect(
      (
        await studentStatusPatch(
          makeReq(`http://localhost:3000/api/v1/students/${student.id}/status`, 'PATCH', {
            status: 'COC_READY',
          }),
          { params: Promise.resolve({ id: student.id }) },
        )
      ).status,
    ).toBe(200);

    const purgeRes = await studentsPurgePost(
      makeReq('http://localhost:3000/api/v1/students/purge', 'POST', {
        studentIds: [student.id],
        confirmation: 'PURGE',
      }),
    );
    expect(purgeRes.status).toBe(200);
    expect(await purgeRes.json()).toEqual({ count: 1 });
  });

  it('§10, §11, §12: Stats role-shaping, Reports, Sub-admin lifecycle, and Audit Logs', async () => {
    // Sub-admin stats omit revenue fields; reports & admin endpoints return 403
    activeCookieToken = subAToken;
    const subStats = await (
      await statsGet(makeReq('http://localhost:3000/api/v1/stats', 'GET'))
    ).json();
    expect(subStats.totalVerifiedCollected).toBeUndefined();
    expect(
      (await cocReportGet(makeReq('http://localhost:3000/api/v1/reports/coc-ready', 'GET'))).status,
    ).toBe(403);
    expect(
      (await financialReportGet(makeReq('http://localhost:3000/api/v1/reports/financial', 'GET')))
        .status,
    ).toBe(403);
    expect(
      (await subAdminsGet(makeReq('http://localhost:3000/api/v1/admin/sub-admins', 'GET'))).status,
    ).toBe(403);
    expect(
      (await auditLogsGet(makeReq('http://localhost:3000/api/v1/admin/audit-logs', 'GET'))).status,
    ).toBe(403);

    // Super Admin
    activeCookieToken = superToken;
    const superStats = await (
      await statsGet(makeReq('http://localhost:3000/api/v1/stats', 'GET'))
    ).json();
    expect(superStats.totalVerifiedCollected).toBe('0.00');

    const cocRes = await cocReportGet(
      makeReq('http://localhost:3000/api/v1/reports/coc-ready', 'GET'),
    );
    expect(cocRes.status).toBe(200);
    const cocBody = await cocRes.json();
    expect(cocBody.organization).toBe('Solana Machinery Rentals and License Center');
    expect(cocBody.reportTitle).toBe('Official Candidate Roster - COC Ready Evaluation');
    expect(cocBody.generatedBy).toBe('Super Administrator');

    const finRes = await financialReportGet(
      makeReq('http://localhost:3000/api/v1/reports/financial', 'GET'),
    );
    expect(finRes.status).toBe(200);

    // Sub-admin limit (seedTestActors already created 2 active sub-admins: subAdminA & subAdminB)
    const limitRes = await subAdminsPost(
      makeReq('http://localhost:3000/api/v1/admin/sub-admins', 'POST', {
        username: 'sub_c',
        email: 'subc@solana.local',
        fullName: 'Sub C',
      }),
    );
    expect(limitRes.status).toBe(409);

    // Deactivate subAdminB -> then create sub_c succeeds with temp password >= 24 chars
    const deactRes = await subAdminPatch(
      makeReq(`http://localhost:3000/api/v1/admin/sub-admins/${actors.subAdminB.id}`, 'PATCH', {
        action: 'deactivate',
      }),
      { params: Promise.resolve({ id: actors.subAdminB.id }) },
    );
    expect(deactRes.status).toBe(200);

    const createSubRes = await subAdminsPost(
      makeReq('http://localhost:3000/api/v1/admin/sub-admins', 'POST', {
        username: 'sub_c',
        email: 'subc@solana.local',
        fullName: 'Sub C',
      }),
    );
    expect(createSubRes.status).toBe(201);
    const createdSub = (await createSubRes.json()) as {
      user: { id: string };
      temporaryPassword: string;
    };
    expect(createdSub.temporaryPassword.length).toBeGreaterThanOrEqual(24);

    // Self-deactivate rejected with 400
    expect(
      (
        await subAdminPatch(
          makeReq(
            `http://localhost:3000/api/v1/admin/sub-admins/${actors.superAdmin.id}`,
            'PATCH',
            { action: 'deactivate' },
          ),
          { params: Promise.resolve({ id: actors.superAdmin.id }) },
        )
      ).status,
    ).toBe(400);

    // Hard delete sub_c (no authored records)
    const delRes = await subAdminDelete(
      makeReq(`http://localhost:3000/api/v1/admin/sub-admins/${createdSub.user.id}`, 'DELETE'),
      { params: Promise.resolve({ id: createdSub.user.id }) },
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ mode: 'hard' });

    // Audit logs accessible to Super Admin & never contain passwordHash
    const auditRes = await auditLogsGet(
      makeReq('http://localhost:3000/api/v1/admin/audit-logs', 'GET'),
    );
    expect(auditRes.status).toBe(200);
    const auditText = await auditRes.text();
    expect(auditText).not.toContain('passwordHash');
    expect(auditText).not.toContain('$argon2');

    // Dashboard Analytics RBAC & validation
    activeCookieToken = undefined;
    expect(
      (await analyticsGet(makeReq('http://localhost:3000/api/v1/analytics?range=6m', 'GET')))
        .status,
    ).toBe(401);

    activeCookieToken = subAToken;
    expect(
      (await analyticsGet(makeReq('http://localhost:3000/api/v1/analytics?range=bad', 'GET')))
        .status,
    ).toBe(400);
    const subAnalyticsRes = await analyticsGet(
      makeReq('http://localhost:3000/api/v1/analytics?range=6m', 'GET'),
    );
    expect(subAnalyticsRes.status).toBe(200);
    const subAnalyticsBody = await subAnalyticsRes.json();
    expect(subAnalyticsBody.people).toHaveLength(6);
    expect(subAnalyticsBody.financial).toBeNull();
    expect(subAnalyticsBody.summary.verifiedCollected).toBeNull();
    expect(subAnalyticsBody.summary.outstandingBalance).toBeNull();
    expect(subAnalyticsBody.summary.pendingApprovalsAmount).toBeNull();

    activeCookieToken = superToken;
    const superAnalyticsRes = await analyticsGet(
      makeReq('http://localhost:3000/api/v1/analytics?range=yearly', 'GET'),
    );
    expect(superAnalyticsRes.status).toBe(200);
    const superAnalyticsBody = await superAnalyticsRes.json();
    expect(superAnalyticsBody.people.length).toBeGreaterThanOrEqual(5);
    expect(superAnalyticsBody.financial.length).toBeGreaterThanOrEqual(5);
    expect(superAnalyticsBody.summary.verifiedCollected).not.toBeNull();
    expect(superAnalyticsBody.summary.outstandingBalance).not.toBeNull();
  });
});
