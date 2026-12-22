import 'server-only';
import { Prisma } from '@/generated/prisma/client';

export interface RequestAuditMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export function isPrismaUniqueViolation(err: unknown, fieldHint?: string): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    if (!fieldHint) return true;
    const target = err.meta?.['target'];
    if (Array.isArray(target)) {
      return target.some((t) => String(t).includes(fieldHint));
    }
    return String(target ?? '').includes(fieldHint);
  }
  return false;
}

