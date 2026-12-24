'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, Download, History, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { AuditLog } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { downloadCsvFile } from '@/lib/export/csv';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { logExportAction } from '@/server/actions/report-actions';
import { EmptyState } from '@/components/ui/empty-state';

export function AuditTrailView({
  logs,
  page,
  total,
  totalPages,
}: {
  logs: AuditLog[];
  page: number;
  total: number;
  totalPages: number;
}) {
  const { dict, fmt } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isExporting, setIsExporting] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  async function handleExportCsv() {
    setIsExporting(true);
    try {
      const auditRes = await logExportAction('AUDIT', {
        page,
        rowCount: logs.length,
      });
      if (!auditRes.ok) {
        toast.error(translateErrorMessage(dict, auditRes.error));
        return;
      }

      downloadCsvFile(
        `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
        [...dict.audit.csvHeaders],
        logs.map((l) => [
          l.createdAt,
          l.actorName ?? dict.common.system,
          l.actionType,
          l.entityAffected,
          l.entityId,
          l.ipAddress ?? '',
          l.requestId ?? '',
        ]),
      );
      toast.success(dict.audit.csvExported);
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{dict.audit.title}</h1>
          <p className="page-subtitle">
            {fmt(dict.audit.subtitle, { total: total.toLocaleString('en-US') })}
          </p>
        </div>
        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportCsv}
          className="btn-secondary h-10 self-start sm:self-auto"
        >
          {isExporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5138ee]" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          )}
          <span>{dict.common.exportCsv}</span>
        </button>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={History}
          title={dict.audit.emptyTitle}
          description={dict.audit.emptyDescription}
        />
      ) : (
        <div
          className={`card-elevated overflow-hidden transition-opacity ${
            isPending ? 'opacity-65' : 'opacity-100'
          }`}
          aria-busy={isPending}
        >
          <div className="divide-y divide-[#eef2f6]">
            {logs.map((log) => {
              const expanded = expandedId === log.id;
              return (
                <div key={log.id} className="transition-colors hover:bg-[#f8f9fc]/80">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : log.id)}
                        aria-label={dict.audit.expandDetailsAria}
                        aria-expanded={expanded}
                        className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-[#0f1528]"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#5138ee] ring-1 ring-indigo-100">
                        {log.actionType}
                      </span>
                      <span className="font-semibold text-[#0f1528]">
                        {log.actorName ?? dict.common.system}
                      </span>
                      <span className="text-slate-500">
                        → <span className="font-medium text-slate-700">{log.entityAffected}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-400">
                          ({log.entityId})
                        </span>
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {log.createdAt.slice(0, 19).replace('T', ' ')} UTC
                    </span>
                  </div>

                  {expanded && (
                    <div className="mx-5 mb-4 rounded-xl border border-[#e6eaf2] bg-[#f8f9fc] p-4 font-mono text-[11px] text-slate-700">
                      <p className="text-slate-500">
                        {dict.audit.ip}{' '}
                        <span className="text-[#0f1528]">{log.ipAddress ?? '—'}</span> ·{' '}
                        {dict.audit.requestId}{' '}
                        <span className="text-[#0f1528]">{log.requestId ?? '—'}</span>
                      </p>
                      <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                        {JSON.stringify(log.payload ?? {}, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[#e6eaf2] bg-[#fafbfd] px-5 py-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2 font-mono font-medium tabular-nums">
              {isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5138ee]" aria-hidden="true" />
              )}
              <span>{fmt(dict.common.pageOf, { page, totalPages: Math.max(1, totalPages) })}</span>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || isPending}
                onClick={() => startTransition(() => router.replace(`/audit?page=${page - 1}`))}
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.previous}
              </button>
              <button
                type="button"
                disabled={page >= totalPages || isPending}
                onClick={() => startTransition(() => router.replace(`/audit?page=${page + 1}`))}
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.next}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
