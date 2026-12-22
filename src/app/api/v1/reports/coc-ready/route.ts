import { NextResponse, type NextRequest } from 'next/server';
import { cocReportFiltersSchema } from '@/application/schemas';
import { createContainer } from '@/infrastructure/container';
import { checkExportRateLimit } from '@/infrastructure/security/rate-limit';
import { mapErrorToResponse } from '@/lib/http/error-mapper';
import { getRequestAuditMeta } from '@/lib/http/request-context';
import { requireCapability } from '@/server/auth/require-capability';

export async function GET(req: NextRequest) {
  const meta = getRequestAuditMeta(req);
  try {
    const session = await requireCapability('DOWNLOAD_COC_PDF_LIST');
    await checkExportRateLimit(session.user.id);

    const sp = req.nextUrl.searchParams;
    const parsed = cocReportFiltersSchema.parse({
      ...(sp.get('fromDate') ? { fromDate: sp.get('fromDate')! } : {}),
      ...(sp.get('toDate') ? { toDate: sp.get('toDate')! } : {}),
      ...(sp.get('category') ? { category: sp.get('category')! } : {}),
    });

    const container = createContainer();
    const candidates = await container.getCOCReadyReport.execute(parsed);

    const filterDateRange =
      parsed.fromDate || parsed.toDate
        ? `${parsed.fromDate ?? 'Start'} to ${parsed.toDate ?? 'Present'}`
        : 'All';
    const categoryFilter = parsed.category || 'ALL';

    await container.auditLogRepo.append({
      userId: session.user.id,
      actorName: session.user.fullName,
      actionType: 'EXPORT_COC_ROSTER',
      entityAffected: 'REPORTS',
      entityId: 'COC_READY',
      payload: {
        fromDate: parsed.fromDate ?? null,
        toDate: parsed.toDate ?? null,
        category: categoryFilter,
        candidateCount: candidates.length,
      },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId,
    });

    return NextResponse.json(
      {
        organization: 'Solana Machinery Rentals and License Center',
        reportTitle: 'Official Candidate Roster - COC Ready Evaluation',
        generatedAt: new Date().toISOString(),
        generatedBy: session.user.fullName,
        filterDateRange,
        categoryFilter,
        candidateCount: candidates.length,
        candidates,
      },
      { status: 200, headers: { 'x-request-id': meta.requestId } },
    );
  } catch (err) {
    return mapErrorToResponse(err, meta.requestId);
  }
}

