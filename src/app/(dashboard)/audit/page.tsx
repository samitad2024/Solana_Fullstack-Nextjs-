import { AuditTrailView } from '@/components/audit/audit-trail-view';
import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="VIEW_AUDIT_LOGS" />;
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? '1') || 1);
  const container = createContainer();
  const paged = await container.getAuditLogs.execute(session.user, {
    page,
    pageSize: 25,
  });

  return (
    <AuditTrailView
      logs={paged.data}
      page={paged.page}
      total={paged.total}
      totalPages={paged.totalPages}
    />
  );
}

