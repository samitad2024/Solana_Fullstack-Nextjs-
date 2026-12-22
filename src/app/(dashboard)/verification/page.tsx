import { VerificationQueue } from '@/components/payments/verification-queue';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function VerificationPage() {
  const session = await getSession();
  if (!session) return null;

  const container = createContainer();
  const pending = await container.getPayments.getPending(session.user);

  return (
    <VerificationQueue
      initialPayments={pending}
      role={session.user.role}
      currentUserId={session.user.id}
    />
  );
}

