'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, FileText } from 'lucide-react';
import { toast } from 'sonner';
import type { Payment } from '@/domain/entities';
import { downloadCsvFile } from '@/lib/export/csv';
import { generateFinancialPdf } from '@/lib/export/financial-pdf';
import { formatETB } from '@/lib/format/money';
import { logExportAction } from '@/server/actions/report-actions';
import { StatusPill } from '@/components/ui/status-pill';

interface FinancialReportViewProps {
  payments: Payment[];
  verifiedTotal: string;
  pendingTotal: string;
  rejectedTotal: string;
  from: string;
  to: string;
  generatedBy: string;
  filterError?: string | null;
}

export function FinancialReportView({
  payments,
  verifiedTotal,
  pendingTotal,
  rejectedTotal,
  from,
  to,
  generatedBy,
  filterError = null,
}: FinancialReportViewProps) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState(from);
  const [toDate, setToDate] = useState(to);

  function applyFilter(e: React.FormEvent) {
    e.preventDefault();
    if (fromDate && toDate && fromDate > toDate) {
      toast.error('Start date ("From") cannot be after end date ("To").');
      return;
    }
    const sp = new URLSearchParams();
    if (fromDate) sp.set('from', fromDate);
    if (toDate) sp.set('to', toDate);
    const qs = sp.toString();
    router.replace(qs ? `/reports/financial?${qs}` : '/reports/financial');
  }

  async function handleCsvExport() {
    const auditRes = await logExportAction('FINANCIAL', {
      format: 'CSV',
      from: from || null,
      to: to || null,
      rowCount: payments.length,
    });
    if (!auditRes.ok) {
      toast.error(auditRes.error);
      return;
    }

    downloadCsvFile(
      `financial-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Payment ID', 'Receipt', 'Trainee', 'Code', 'Date', 'Method', 'Status', 'Amount (ETB)'],
      payments.map((p) => [
        p.paymentId,
        p.receiptNumber,
        p.studentName ?? p.studentSnapshot?.fullName ?? '—',
        p.studentCode ?? p.studentSnapshot?.studentCode ?? '—',
        p.paymentDate,
        p.paymentMethod,
        p.verificationStatus,
        p.paidAmount,
      ]),
    );
    toast.success('Financial report CSV exported.');
  }

  async function handlePdfExport() {
    const auditRes = await logExportAction('FINANCIAL', {
      format: 'PDF',
      from: from || null,
      to: to || null,
      rowCount: payments.length,
    });
    if (!auditRes.ok) {
      toast.error(auditRes.error);
      return;
    }

    await generateFinancialPdf({
      generatedAt: new Date().toISOString(),
      generatedBy,
      periodLabel: from || to ? `${from || 'Start'} to ${to || 'Present'}` : 'All Time',
      verifiedTotal,
      pendingTotal,
      rejectedTotal,
      payments,
    });
    toast.success('Financial report PDF downloaded.');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Financial Reports</h1>
          <p className="text-xs text-slate-500">
            Authoritative ledger totals across {payments.length} transaction(s) (retained
            COC-purged payments included)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCsvExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePdfExport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {filterError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          {filterError}
        </div>
      )}

      <form onSubmit={applyFilter} className="card-minimal flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">From</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">To</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Apply
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              router.replace('/reports/financial');
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        )}
      </form>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Verified Revenue</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-emerald-700">
            {formatETB(verifiedTotal)}
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Pending (Unverified)</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-amber-700">
            {formatETB(pendingTotal)}
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Rejected (Excluded)</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-red-700">
            {formatETB(rejectedTotal)}
          </p>
        </div>
      </div>

      <div className="card-minimal overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Payment ID</th>
              <th scope="col" className="px-4 py-3">Trainee</th>
              <th scope="col" className="px-4 py-3">Date</th>
              <th scope="col" className="px-4 py-3">Method</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {payments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No payments match this period.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono font-semibold">{p.paymentId}</td>
                  <td className="px-4 py-3">
                    {p.studentName ?? p.studentSnapshot?.fullName ?? '—'}{' '}
                    {p.studentStatusAtDeletion === 'COC_COMPLETED' && (
                      <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        Purged
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono">{p.paymentDate}</td>
                  <td className="px-4 py-3">{p.paymentMethod}</td>
                  <td className="px-4 py-3">
                    <StatusPill status={p.verificationStatus} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">
                    {formatETB(p.paidAmount)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
