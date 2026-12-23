'use server';

import { headers } from 'next/headers';
import { createContainer } from '@/infrastructure/container';
import { checkExportRateLimit } from '@/infrastructure/security/rate-limit';
import { toActionError, type ActionResult } from '@/lib/http/action-result';
import { requireCapability } from '@/server/auth/require-capability';

async function getActionMeta() {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for');
  return {
    ipAddress: forwarded?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '127.0.0.1',
    userAgent: hdrs.get('user-agent')?.slice(0, 255) ?? null,
    requestId: hdrs.get('x-request-id') ?? null,
  };
}

export async function logExportAction(
  kind: 'FINANCIAL' | 'COC_ROSTER' | 'AUDIT',
  details: Record<string, unknown> = {},
): Promise<ActionResult<{ logged: true }>> {
  try {
    const capability =
      kind === 'FINANCIAL'
        ? 'EXPORT_FINANCIAL_REPORT'
        : kind === 'COC_ROSTER'
          ? 'DOWNLOAD_COC_PDF_LIST'
          : 'VIEW_AUDIT_LOGS';

    const session = await requireCapability(capability);
    await checkExportRateLimit(session.user.id);

    const meta = await getActionMeta();
    const container = createContainer();

    const actionType =
      kind === 'FINANCIAL'
        ? 'EXPORT_FINANCIAL_REPORT'
        : kind === 'COC_ROSTER'
          ? 'EXPORT_COC_ROSTER'
          : 'EXPORT_AUDIT_LOGS';

    const entityAffected = kind === 'AUDIT' ? 'AUDIT' : 'REPORTS';
    const entityId =
      kind === 'FINANCIAL' ? 'FINANCIAL' : kind === 'COC_ROSTER' ? 'COC_READY' : 'AUDIT_TRAIL';

    await container.auditLogRepo.append({
      userId: session.user.id,
      actorName: session.user.fullName,
      actionType,
      entityAffected,
      entityId,
      payload: details,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { ok: true, data: { logged: true } };
  } catch (err) {
    return toActionError(err);
  }
}
