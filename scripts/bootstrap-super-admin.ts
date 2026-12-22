import readline from 'node:readline';
import { PrismaAuditLogRepository } from '../src/infrastructure/prisma/AuditLogRepository';
import { disconnectPrisma, prisma } from '../src/infrastructure/prisma/client';
import { PrismaUserRepository } from '../src/infrastructure/prisma/UserRepository';
import { hashPassword, validatePasswordPolicy } from '../src/infrastructure/security/password';

async function promptHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    return '';
  }
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const mutable = rl as unknown as {
      stdoutMuted?: boolean;
      _writeToOutput?: (s: string) => void;
    };
    mutable.stdoutMuted = true;
    mutable._writeToOutput = function writeMuted(str: string) {
      if (!mutable.stdoutMuted) {
        process.stdout.write(str);
      }
    };
    rl.question(question, (answer) => {
      mutable.stdoutMuted = false;
      process.stdout.write('\n');
      rl.close();
      resolve(answer);
    });
  });
}

async function main(): Promise<void> {
  const username = process.env['BOOTSTRAP_SUPER_ADMIN_USERNAME']?.trim();
  const email = process.env['BOOTSTRAP_SUPER_ADMIN_EMAIL']?.trim();
  const fullName = process.env['BOOTSTRAP_SUPER_ADMIN_FULL_NAME']?.trim();
  let password = process.env['BOOTSTRAP_SUPER_ADMIN_PASSWORD'];

  if (!username || !email || !fullName) {
    console.error(
      'Missing required environment variables: BOOTSTRAP_SUPER_ADMIN_USERNAME, BOOTSTRAP_SUPER_ADMIN_EMAIL, BOOTSTRAP_SUPER_ADMIN_FULL_NAME, BOOTSTRAP_SUPER_ADMIN_PASSWORD',
    );
    process.exit(1);
  }

  if (!password) {
    if (process.stdin.isTTY) {
      const p1 = await promptHidden('Enter Super Admin password: ');
      const p2 = await promptHidden('Confirm Super Admin password: ');
      if (p1 !== p2) {
        console.error('Passwords do not match.');
        process.exit(1);
      }
      password = p1;
    } else {
      console.error(
        'Missing required environment variable: BOOTSTRAP_SUPER_ADMIN_PASSWORD (plus BOOTSTRAP_SUPER_ADMIN_USERNAME, BOOTSTRAP_SUPER_ADMIN_EMAIL, BOOTSTRAP_SUPER_ADMIN_FULL_NAME).',
      );
      process.exit(1);
    }
  }

  const existingSuper = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
  if (existingSuper) {
    console.error(
      'A Super Administrator already exists. Bootstrap can only run once. Use the application to manage accounts.',
    );
    process.exit(1);
  }

  const policy = validatePasswordPolicy(password, username);
  if (!policy.valid) {
    console.error(`Password policy violation: ${policy.errors.join(' ')}`);
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);

  await prisma.$transaction(async (tx) => {
    const userRepo = new PrismaUserRepository(tx);
    const auditRepo = new PrismaAuditLogRepository(tx);

    await userRepo.create({
      username,
      email,
      passwordHash,
      fullName,
      role: 'SUPER_ADMIN',
      isActive: true,
      mustChangePassword: true,
    });

    await auditRepo.append({
      userId: null,
      actorName: 'SYSTEM_BOOTSTRAP',
      actionType: 'BOOTSTRAP_SUPER_ADMIN',
      entityAffected: 'USERS',
      entityId: username,
      payload: { username, role: 'SUPER_ADMIN' },
    });
  });

  console.log(
    `Super Administrator "${username}" bootstrapped successfully. You must change your password at first login.`,
  );
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'Bootstrap failed.');
    process.exit(1);
  })
  .finally(async () => {
    await disconnectPrisma();
  });

