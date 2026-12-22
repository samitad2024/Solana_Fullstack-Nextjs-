import 'server-only';
import crypto from 'node:crypto';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import type { RequestAuditMeta } from '@/application/use-cases/shared/auditContext';
import type { PaymentProof, User } from '@/domain/entities';
import { ConflictError, ValidationError } from '@/domain/errors/DomainError';
import { env } from '@/env';
import { PrismaAuditLogRepository } from '@/infrastructure/prisma/AuditLogRepository';
import { prisma } from '@/infrastructure/prisma/client';
import { PrismaPaymentRepository } from '@/infrastructure/prisma/PaymentRepository';
import { getStorageProvider, type StorageProvider } from './index';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

export interface ProcessedProof {
  buffer: Buffer;
  fileType: string;
  ext: string;
  fileSize: number;
  checksumSha256: string;
}

export async function processAndValidateProofBuffer(rawBuffer: Buffer): Promise<ProcessedProof> {
  if (!rawBuffer || rawBuffer.length === 0) {
    throw new ValidationError('Validation Error: Uploaded proof file is empty (0 bytes).');
  }

  const maxBytes = env.MAX_PROOF_SIZE_MB * 1024 * 1024;
  if (rawBuffer.length > maxBytes) {
    throw new ValidationError(
      `Validation Error: Proof file exceeds the ${env.MAX_PROOF_SIZE_MB} MB limit.`,
    );
  }

  const detected = await fileTypeFromBuffer(rawBuffer);
  if (!detected || !ALLOWED_MIMES.has(detected.mime)) {
    throw new ValidationError(
      'Validation Error: Unsupported file type. Accepted types: JPEG, PNG, WebP, PDF.',
    );
  }

  let finalBuffer: Buffer;
  let finalMime: string;
  let ext: string;

  if (detected.mime === 'application/pdf') {
    finalBuffer = rawBuffer;
    finalMime = 'application/pdf';
    ext = 'pdf';
  } else {
    finalBuffer = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    finalMime = 'image/webp';
    ext = 'webp';
  }

  const checksumSha256 = crypto.createHash('sha256').update(finalBuffer).digest('hex');

  return {
    buffer: finalBuffer,
    fileType: finalMime,
    ext,
    fileSize: finalBuffer.length,
    checksumSha256,
  };
}

export async function attachProofToPayment(params: {
  paymentUuid: string;
  fileName: string;
  rawBuffer: Buffer;
  actor: User;
  meta?: RequestAuditMeta;
  storage?: StorageProvider;
}): Promise<PaymentProof> {
  const storage = params.storage ?? getStorageProvider();
  const processed = await processAndValidateProofBuffer(params.rawBuffer);

  const paymentRepo = new PrismaPaymentRepository(prisma);
  const existingCount = await paymentRepo.countProofsByPaymentId(params.paymentUuid);
  if (existingCount >= env.MAX_PROOFS_PER_PAYMENT) {
    throw new ValidationError(
      `Validation Error: Maximum of ${env.MAX_PROOFS_PER_PAYMENT} proofs per payment reached.`,
    );
  }

  const duplicate = await paymentRepo.findProofByChecksum(processed.checksumSha256);
  if (duplicate) {
    if (duplicate.paymentId !== params.paymentUuid) {
      const otherPayment = await paymentRepo.findByIdOrCode(duplicate.paymentId);
      const label = otherPayment?.paymentId ?? duplicate.paymentId;
      throw new ConflictError(
        `This exact proof image is already attached to payment ${label}. Verify you are not re-using a receipt.`,
      );
    }
    throw new ConflictError('This exact proof is already attached to this payment.');
  }

  const proofUuid = crypto.randomUUID();
  const storageKey = `${params.paymentUuid}/${proofUuid}.${processed.ext}`;

  await storage.put(storageKey, processed.buffer, processed.fileType);

  try {
    return await prisma.$transaction(async (tx) => {
      const txPaymentRepo = new PrismaPaymentRepository(tx);
      const txAuditRepo = new PrismaAuditLogRepository(tx);

      const proof = await txPaymentRepo.createProof({
        paymentId: params.paymentUuid,
        fileName: params.fileName.slice(0, 255) || `proof.${processed.ext}`,
        fileType: processed.fileType,
        fileSize: processed.fileSize,
        storageKey,
        checksumSha256: processed.checksumSha256,
        uploadedBy: params.actor.id,
      });

      await txAuditRepo.append({
        userId: params.actor.id,
        actorName: params.actor.fullName,
        actionType: 'UPLOAD_PROOF',
        entityAffected: 'PAYMENTS',
        entityId: params.paymentUuid,
        payload: {
          proofId: proof.id,
          fileType: proof.fileType,
          fileSize: proof.fileSize,
          checksumSha256: proof.checksumSha256,
        },
        ipAddress: params.meta?.ipAddress ?? null,
        userAgent: params.meta?.userAgent ?? null,
        requestId: params.meta?.requestId ?? null,
      });

      return proof;
    });
  } catch (err) {
    // Compensating delete so no orphan file remains in storage (BE-13-12)
    await storage.delete(storageKey).catch(() => undefined);
    throw err;
  }
}

