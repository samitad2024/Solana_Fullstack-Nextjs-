import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { prisma } from '@/infrastructure/prisma/client';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  if (session.user.mustChangePassword) {
    redirect('/change-password');
  }

  const pendingCount = await prisma.payment.count({
    where: {
      verificationStatus: 'PENDING',
      ...(session.user.role === 'SUB_ADMIN' ? { recordedBy: session.user.id } : {}),
    },
  });

  return (
    <DashboardShell user={session.user} pendingCount={pendingCount}>
      {children}
    </DashboardShell>
  );
}

