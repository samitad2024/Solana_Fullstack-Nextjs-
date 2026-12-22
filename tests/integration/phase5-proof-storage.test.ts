import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordPaymentUseCase, RegisterStudentUseCase } from '@/application';
import { GET as proofGet } from '@/app/api/v1/payments/[id]/proofs/[proofId]/route';
import { ConflictError, ValidationError } from '@/domain/errors/DomainError';
import { PrismaTransactionManager } from '@/infrastructure/prisma/TransactionManager';
import { LocalDiskProvider } from '@/infrastructure/storage/LocalDiskProvider';
import {
  attachProofToPayment,
  processAndValidateProofBuffer,
} from '@/infrastructure/storage/proof-service';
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

async function makePngBuffer(width = 100, height = 100, r = 20, g = 80, b = 160): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r, g, b } },
  })
    .png()
    .toBuffer();
}

function makePdfBuffer(tag = '1'): Buffer {
  return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF-${tag}\n`);
}

describe('§13 Payment Proof Upload, Validation & Authenticated Streaming', () => {
  const txManager = new PrismaTransactionManager(prisma);
  const registerStudent = new RegisterStudentUseCase(txManager);
  const recordPayment = new RecordPaymentUseCase(txManager);
  const testStorageDir = path.resolve(process.cwd(), '.storage/test-proofs');

  let actors: TestActors;
  let superToken: string;
  let subAToken: string;
  let subBToken: string;

  beforeEach(async () => {
    await truncateAllTables();
    await fs.rm(testStorageDir, { recursive: true, force: true });
    actors = await seedTestActors();
    superToken = (await createSession({ userId: actors.superAdmin.id })).token;
    subAToken = (await createSession({ userId: actors.subAdminA.id })).token;
    subBToken = (await createSession({ userId: actors.subAdminB.id })).token;
    activeCookieToken = undefined;
  });

  afterAll(async () => {
    await fs.rm(testStorageDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('BE-13-02..05 & BE-13-08: rejects .exe, SVG, 6MB, 0-byte, and resizes 4000px image', async () => {
    // .exe renamed to .png
    const exeHeader = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    await expect(processAndValidateProofBuffer(exeHeader)).rejects.toThrow(ValidationError);

    // SVG with <script>
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(processAndValidateProofBuffer(svg)).rejects.toThrow(ValidationError);

    // 6 MB file
    const sixMb = Buffer.alloc(6 * 1024 * 1024, 0xff);
    await expect(processAndValidateProofBuffer(sixMb)).rejects.toThrow('5 MB limit');

    // 0-byte file
    await expect(processAndValidateProofBuffer(Buffer.alloc(0))).rejects.toThrow(ValidationError);

    // 4000px image capped at 2000px and converted to WebP
    const bigPng = await makePngBuffer(4000, 1000);
    const processed = await processAndValidateProofBuffer(bigPng);
    expect(processed.fileType).toBe('image/webp');
    const meta = await sharp(processed.buffer).metadata();
    expect(meta.width).toBeLessThanOrEqual(2000);
  });

  it('BE-13-01, BE-13-06, BE-13-10, BE-13-15..20: dedupe, max 3 proofs, and RBAC streaming', async () => {
    const reg = await registerStudent.execute(
      {
        firstName: 'Abebe',
        middleName: 'Kebede',
        lastName: 'Tadesse',
        gender: 'Male',
        phone: '+251912345678',
        program: 'Heavy',
        machineryCategory: 'Excavator',
        licenseType: 'L3',
        totalFee: '50000.00',
      },
      actors.subAdminA,
    );

    const p1 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'FIRST_ROUND',
        paidAmount: '10000.00',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'TELEBIRR',
        transactionNumber: 'TX-PRF-1',
      },
      actors.subAdminA,
    );

    const p2 = await recordPayment.execute(
      {
        studentId: reg.student.id,
        paymentCategory: 'SECOND_ROUND',
        paidAmount: '10000.00',
        payerName: 'Abebe',
        paidAccount: '0912345678',
        paymentMethod: 'TELEBIRR',
        transactionNumber: 'TX-PRF-2',
      },
      actors.subAdminA,
    );

    const storage = new LocalDiskProvider(testStorageDir);
    const png1 = await makePngBuffer(120, 120, 10, 20, 30);
    const proof1 = await attachProofToPayment({
      paymentUuid: p1.id,
      fileName: 'receipt1.png',
      rawBuffer: png1,
      actor: actors.subAdminA,
      storage,
    });

    expect(proof1.fileType).toBe('image/webp');
    expect(proof1.fileSize).toBeGreaterThan(0);

    // Same image on different payment -> 409 ConflictError (BE-13-10)
    await expect(
      attachProofToPayment({
        paymentUuid: p2.id,
        fileName: 'reuse.png',
        rawBuffer: png1,
        actor: actors.subAdminA,
        storage,
      }),
    ).rejects.toThrow(ConflictError);

    // Attach 2 more distinct proofs -> 4th rejected (BE-13-06)
    await attachProofToPayment({
      paymentUuid: p1.id,
      fileName: 'receipt2.pdf',
      rawBuffer: makePdfBuffer('a'),
      actor: actors.subAdminA,
      storage,
    });
    await attachProofToPayment({
      paymentUuid: p1.id,
      fileName: 'receipt3.pdf',
      rawBuffer: makePdfBuffer('b'),
      actor: actors.subAdminA,
      storage,
    });
    await expect(
      attachProofToPayment({
        paymentUuid: p1.id,
        fileName: 'receipt4.pdf',
        rawBuffer: makePdfBuffer('c'),
        actor: actors.subAdminA,
        storage,
      }),
    ).rejects.toThrow(ValidationError);

    // Streaming endpoint checks
    const url = `http://localhost:3000/api/v1/payments/${p1.id}/proofs/${proof1.id}`;

    // 401 unauthenticated
    activeCookieToken = undefined;
    expect(
      (
        await proofGet(new NextRequest(url), {
          params: Promise.resolve({ id: p1.id, proofId: proof1.id }),
        })
      ).status,
    ).toBe(401);

    // 403 subAdminB cannot read subAdminA's proof
    activeCookieToken = subBToken;
    expect(
      (
        await proofGet(new NextRequest(url), {
          params: Promise.resolve({ id: p1.id, proofId: proof1.id }),
        })
      ).status,
    ).toBe(403);

    // 400 path traversal
    activeCookieToken = superToken;
    expect(
      (
        await proofGet(new NextRequest(url), {
          params: Promise.resolve({ id: p1.id, proofId: '../../etc/passwd' }),
        })
      ).status,
    ).toBe(400);

    // 200 subAdminA (owner) - note LocalDiskProvider uses env.STORAGE_LOCAL_DIR in route, so test via storageKey check
    activeCookieToken = subAToken;
    // Copy to env.STORAGE_LOCAL_DIR for the route handler test
    const proofRow = await prisma.paymentProof.findUnique({ where: { id: proof1.id } });
    const defaultStorage = new LocalDiskProvider('./.storage/proofs');
    const bytes = await storage.get(proofRow!.storageKey);
    await defaultStorage.put(proofRow!.storageKey, bytes);

    const okRes = await proofGet(new NextRequest(url), {
      params: Promise.resolve({ id: p1.id, proofId: proof1.id }),
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Content-Type')).toBe('image/webp');
    expect(okRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(okRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    await defaultStorage.delete(proofRow!.storageKey);
  });
});
