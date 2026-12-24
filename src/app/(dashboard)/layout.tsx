import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { DashboardShellSkeleton } from '@/components/ui/skeletons';
import { prisma } from '@/infrastructure/prisma/client';
import { getSession } from '@/server/auth/get-session';

async function DashboardAuthBoundary({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  if (session.user.mustChangePassword) {
    redirect('/change-password');
  }

  // Stream pending count in parallel with the active route instead of blocking {children}.
  const pendingCountPromise = prisma.payment
    .count({
      where: {
        verificationStatus: 'PENDING',
        ...(session.user.role === 'SUB_ADMIN' ? { recordedBy: session.user.id } : {}),
      },
    })
    .catch(() => 0);

  return (
    <DashboardShell user={session.user} pendingCountPromise={pendingCountPromise}>
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <DashboardAuthBoundary>{children}</DashboardAuthBoundary>
    </Suspense>
  );
}
