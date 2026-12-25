import { Suspense } from 'react';
import { VerificationQueue } from '@/components/payments/verification-queue';
import { VerificationSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { todayInAddis } from '@/lib/format/date';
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
      todayDate={todayInAddis()}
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
