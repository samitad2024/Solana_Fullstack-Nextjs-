import { cocReportFiltersSchema } from '@/application/schemas';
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
  const parsed = cocReportFiltersSchema.safeParse({
    ...(sp.fromDate ? { fromDate: sp.fromDate } : {}),
    ...(sp.toDate ? { toDate: sp.toDate } : {}),
    ...(sp.category ? { category: sp.category } : {}),
  });

  const fromDate = parsed.success ? (parsed.data.fromDate ?? '') : '';
  const toDate = parsed.success ? (parsed.data.toDate ?? '') : '';
  const category = parsed.success ? (parsed.data.category ?? 'ALL') : 'ALL';
  const filterError = parsed.success
    ? null
    : (parsed.error.issues[0]?.message ?? 'Invalid COC roster filter.');

  const container = createContainer();
  const candidates = await container.getCOCReadyReport.execute({
    ...(fromDate ? { fromDate } : {}),
    ...(toDate ? { toDate } : {}),
    ...(category && category !== 'ALL' ? { category } : {}),
  });

  return (
    <COCRosterView
      candidates={candidates}
      fromDate={fromDate}
      toDate={toDate}
      category={category}
      generatedBy={session.user.fullName}
      filterError={filterError}
    />
  );
}
