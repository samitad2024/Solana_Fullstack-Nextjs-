import { Suspense } from 'react';
import { AuditTrailView } from '@/components/audit/audit-trail-view';
import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { AuditTrailSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

async function AuditContent({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [session, sp] = await Promise.all([getSession(), searchParams]);
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="VIEW_AUDIT_LOGS" />;
  }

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

export default function AuditPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return (
    <Suspense fallback={<AuditTrailSkeleton />}>
      <AuditContent searchParams={searchParams} />
    </Suspense>
  );
}
