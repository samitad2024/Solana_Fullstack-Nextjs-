import { prisma } from '@/infrastructure/prisma/client';

export async function truncateAllTables(): Promise<void> {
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

export { prisma };

