import { RestrictedPanel } from '@/components/layout/restricted-panel';
import { COCRosterView } from '@/components/reports/coc-roster-view';
import { createContainer } from '@/infrastructure/container';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function COCRosterPage({
  searchParams,
}: {
  searchParams: Promise<{ fromDate?: string; toDate?: string; category?: string }>;
}) {
  const session = await getSession();
  if (!session) return null;
  if (session.user.role !== 'SUPER_ADMIN') {
    return <RestrictedPanel capability="DOWNLOAD_COC_PDF_LIST" />;
  }

  const sp = await searchParams;
  const container = createContainer();
  const candidates = await container.getCOCReadyReport.execute({
    ...(sp.fromDate ? { fromDate: sp.fromDate } : {}),
    ...(sp.toDate ? { toDate: sp.toDate } : {}),
    ...(sp.category ? { category: sp.category } : {}),
  });

  return (
    <COCRosterView
      candidates={candidates}
      fromDate={sp.fromDate ?? ''}
      toDate={sp.toDate ?? ''}
      category={sp.category ?? 'ALL'}
      generatedBy={session.user.fullName}
    />
  );
}

