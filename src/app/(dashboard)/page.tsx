import { Suspense } from 'react';
import { analyticsRangeSchema } from '@/application/schemas';
import { OperationsDashboard } from '@/components/dashboard/operations-dashboard';
import { DashboardSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, sp] = await Promise.all([getSession(), searchParams]);
  if (!session) return null;

  const rawRange = typeof sp['range'] === 'string' ? sp['range'] : undefined;
  const parsedRange = analyticsRangeSchema.safeParse(rawRange);
  const initialRange = parsedRange.success ? parsedRange.data : '6m';

  const isSuperAdmin = session.user.role === 'SUPER_ADMIN';
  const container = createContainer();

  const [initialAnalytics, provisionalCode] = await Promise.all([
    container.getDashboardAnalytics.execute(initialRange, {
      includeFinancial: isSuperAdmin,
    }),
    container.getStudents.getNextStudentCode(),
  ]);

  return (
    <OperationsDashboard
      initialData={initialAnalytics}
      canViewFinancial={isSuperAdmin}
      provisionalCode={provisionalCode}
    />
  );
}

export default function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
