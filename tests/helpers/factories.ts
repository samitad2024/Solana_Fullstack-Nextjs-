import type { User } from '@/domain/entities';
import { PrismaUserRepository } from '@/infrastructure/prisma/UserRepository';
import { prisma } from './db';

export interface TestActors {
  superAdmin: User;
  subAdminA: User;
  subAdminB: User;
  subAdminInactive: User;
}

export async function seedTestActors(): Promise<TestActors> {
  const userRepo = new PrismaUserRepository(prisma);
  const superAdmin = await userRepo.create({
    username: 'superadmin',
    email: 'super@solana.local',
    passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$hash',
    fullName: 'Super Administrator',
    role: 'SUPER_ADMIN',
    isActive: true,
  });

  const subAdminA = await userRepo.create({
    username: 'subadmin_a',
    email: 'suba@solana.local',
    passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$hash',
    fullName: 'Sub Admin A',
    role: 'SUB_ADMIN',
    isActive: true,
    createdByUserId: superAdmin.id,
  });

  const subAdminB = await userRepo.create({
    username: 'subadmin_b',
    email: 'subb@solana.local',
    passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$hash',
    fullName: 'Sub Admin B',
    role: 'SUB_ADMIN',
    isActive: true,
    createdByUserId: superAdmin.id,
  });

  const subAdminInactive = await userRepo.create({
    username: 'subadmin_inactive',
    email: 'subinactive@solana.local',
    passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$dummy$hash',
    fullName: 'Inactive Sub Admin',
    role: 'SUB_ADMIN',
    isActive: false,
    createdByUserId: superAdmin.id,
  });

  return { superAdmin, subAdminA, subAdminB, subAdminInactive };
}

