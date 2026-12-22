import { env } from '../src/env';
import { disconnectPrisma, prisma } from '../src/infrastructure/prisma/client';

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run dev seed script in production.');
  }

  console.log('Dev seed check complete. Use `npm run bootstrap:super-admin` to create the Super Administrator.');
  await prisma.$queryRaw`SELECT 1`;
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'Seed failed.');
    process.exit(1);
  })
  .finally(async () => {
    await disconnectPrisma();
  });

