import { analyticsRangeSchema } from '@/application/schemas';
import { OperationsDashboard } from '@/components/dashboard/operations-dashboard';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!session) return null;

  const sp = await searchParams;
  const rawRange = typeof sp['range'] === 'string' ? sp['range'] : undefined;
  const parsedRange = analyticsRangeSchema.safeParse(rawRange);
  const initialRange = parsedRange.success ? parsedRange.data : '6m';

  const isSuperAdmin = session.user.role === 'SUPER_ADMIN';
  const container = createContainer();

  const initialAnalytics = await container.getDashboardAnalytics.execute(initialRange, {
    includeFinancial: isSuperAdmin,
  });

  return <OperationsDashboard initialData={initialAnalytics} canViewFinancial={isSuperAdmin} />;
}
