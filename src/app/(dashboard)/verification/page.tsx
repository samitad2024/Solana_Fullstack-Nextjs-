import { Suspense } from 'react';
import { VerificationQueue } from '@/components/payments/verification-queue';
import { VerificationSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

async function VerificationContent() {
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

export default function VerificationPage() {
  return (
    <Suspense fallback={<VerificationSkeleton />}>
      <VerificationContent />
    </Suspense>
  );
}
