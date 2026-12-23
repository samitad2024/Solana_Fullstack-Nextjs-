'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import type { AuditLog } from '@/domain/entities';
import { downloadCsvFile } from '@/lib/export/csv';
import { logExportAction } from '@/server/actions/report-actions';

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
  const router = useRouter();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  async function handleExportCsv() {
    const auditRes = await logExportAction('AUDIT', {
      page,
      rowCount: logs.length,
    });
    if (!auditRes.ok) {
      toast.error(auditRes.error);
      return;
    }

    downloadCsvFile(
      `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Action', 'Entity', 'Entity ID', 'IP', 'Request ID'],
      logs.map((l) => [
        l.createdAt,
        l.actorName ?? 'System',
        l.actionType,
        l.entityAffected,
        l.entityId,
        l.ipAddress ?? '',
        l.requestId ?? '',
      ]),
    );
    toast.success('Audit log CSV exported.');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Audit Trail</h1>
          <p className="text-xs text-slate-500">
            Immutable, append-only system activity log ({total} total entries)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="card-minimal divide-y divide-slate-200 overflow-hidden">
        {logs.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">No matching entries.</p>
        ) : (
          logs.map((log) => {
            const expanded = expandedId === log.id;
            return (
              <div key={log.id} className="p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : log.id)}
                      aria-label="Expand audit details"
                      className="rounded p-1 text-slate-500 hover:bg-slate-100"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                      {log.actionType}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {log.actorName ?? 'System'}
                    </span>
                    <span className="text-slate-500">
                      → {log.entityAffected} ({log.entityId})
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {log.createdAt.slice(0, 19).replace('T', ' ')} UTC
                  </span>
                </div>

                {expanded && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
                    <p>
                      IP: {log.ipAddress ?? '—'} · Request ID: {log.requestId ?? '—'}
                    </p>
                    <pre className="mt-2 overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(log.payload ?? {}, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600">
        <span className="font-mono">
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => router.replace(`/audit?page=${page - 1}`)}
            className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => router.replace(`/audit?page=${page + 1}`)}
            className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

