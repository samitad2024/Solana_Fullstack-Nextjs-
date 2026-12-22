import { NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/prisma/client';

export async function GET() {
  let db: 'up' | 'down' = 'down';
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB timeout')), 2000)),
    ]);
    db = 'up';
  } catch {
    db = 'down';
  }

  return NextResponse.json(
    {
      status: db === 'up' ? 'ok' : 'degraded',
      version: '0.1.0',
      db,
      time: new Date().toISOString(),
    },
    { status: db === 'up' ? 200 : 503 },
  );
}

