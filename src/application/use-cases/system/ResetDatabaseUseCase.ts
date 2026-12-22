import 'server-only';
import type { User } from '@/domain/entities';
import { AuthorizationError, ValidationError } from '@/domain/errors/DomainError';
import { assertSuperAdmin } from '@/domain/policies/AccessPolicy';
import { env } from '@/env';
import { prisma } from '@/infrastructure/prisma/client';

export class ResetDatabaseUseCase {
  public async execute(actor: User, confirmation: string): Promise<void> {
    if (env.NODE_ENV === 'production') {
      throw new AuthorizationError('Database reset is disabled in production.');
    }

    assertSuperAdmin(actor);

    if (confirmation !== 'RESET_DEV_DATABASE') {
      throw new ValidationError('Invalid confirmation phrase for database reset.');
    }

    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        payment_proofs,
        payments,
        students,
        sessions,
        sequences,
        system_settings,
        users
      RESTART IDENTITY CASCADE;
    `);
  }
}

