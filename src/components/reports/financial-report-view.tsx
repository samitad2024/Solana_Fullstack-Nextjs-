'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, CheckCircle2, Clock, Download, FileText, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Payment } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { downloadCsvFile } from '@/lib/export/csv';
import { generateFinancialPdf } from '@/lib/export/financial-pdf';
import { formatETB } from '@/lib/format/money';
import { translateErrorMessage, translatePaymentMethod } from '@/lib/i18n/helpers';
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
  const { locale, dict, fmt } = useI18n();
  const router = useRouter();
  const [fromDate, setFromDate] = useState(from);
  const [toDate, setToDate] = useState(to);

  function applyFilter(e: React.FormEvent) {
    e.preventDefault();
    if (fromDate && toDate && fromDate > toDate) {
      toast.error(dict.errors.invalidDateRange);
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
      toast.error(translateErrorMessage(dict, auditRes.error));
      return;
    }

    downloadCsvFile(
      `financial-report-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Payment ID',
        'Receipt',
        'Trainee',
        'Code',
        'Trainee Status',
        'Date',
        'Method',
        'Status',
        'Amount (ETB)',
      ],
      payments.map((p) => [
        p.paymentId,
        p.receiptNumber,
        p.studentName ?? p.studentSnapshot?.fullName ?? '—',
        p.studentCode ?? p.studentSnapshot?.studentCode ?? '—',
        p.studentStatusAtDeletion === 'COC_COMPLETED' ? 'PURGED' : (p.studentStatus ?? '—'),
        p.paymentDate,
        p.paymentMethod,
        p.verificationStatus,
        p.paidAmount,
      ]),
    );
    toast.success(dict.reports.financial.csvExported);
  }

  async function handlePdfExport() {
    const auditRes = await logExportAction('FINANCIAL', {
      format: 'PDF',
      from: from || null,
      to: to || null,
      rowCount: payments.length,
    });
    if (!auditRes.ok) {
      toast.error(translateErrorMessage(dict, auditRes.error));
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
    toast.success(dict.reports.financial.pdfDownloaded);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{dict.reports.financial.title}</h1>
          <p className="page-subtitle">
            {fmt(dict.reports.financial.subtitle, { count: payments.length })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={handleCsvExport} className="btn-secondary h-10 px-3.5">
            <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>{dict.common.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={handlePdfExport}
            title={locale === 'am' ? dict.common.pdfEnglishOnlyNote : undefined}
            className="btn-primary h-10"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>{dict.common.exportPdf}</span>
          </button>
        </div>
      </div>

      {locale === 'am' && (
        <p className="text-[11px] text-slate-500">{dict.common.pdfEnglishOnlyNote}</p>
      )}

      {filterError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {translateErrorMessage(dict, filterError)}
        </div>
      )}

      <form onSubmit={applyFilter} className="card-elevated flex flex-wrap items-end gap-3.5 p-4">
        <div>
          <label htmlFor="financial-from-date" className="field-label">
            {dict.reports.financial.from}
          </label>
          <input
            id="financial-from-date"
            name="from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="input-field mt-1.5 h-9 px-3 font-mono text-xs"
          />
        </div>
        <div>
          <label htmlFor="financial-to-date" className="field-label">
            {dict.reports.financial.to}
          </label>
          <input
            id="financial-to-date"
            name="to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="input-field mt-1.5 h-9 px-3 font-mono text-xs"
          />
        </div>
        <button type="submit" className="btn-primary h-9 px-4 text-xs">
          {dict.common.apply}
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFromDate('');
              setToDate('');
              router.replace('/reports/financial');
            }}
            className="btn-secondary h-9"
          >
            {dict.common.reset}
          </button>
        )}
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="card-elevated machinery-border flex items-center gap-3.5 p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-slate-500">
              {dict.reports.financial.verifiedRevenue}
            </p>
            <p className="mt-0.5 truncate whitespace-nowrap font-mono text-xl font-bold tracking-tight text-emerald-600 tabular-nums">
              {formatETB(verifiedTotal)}
            </p>
          </div>
        </div>
        <div className="card-elevated machinery-border flex items-center gap-3.5 p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100/80">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-slate-500">
              {dict.reports.financial.pendingUnverified}
            </p>
            <p className="mt-0.5 truncate whitespace-nowrap font-mono text-xl font-bold tracking-tight text-amber-600 tabular-nums">
              {formatETB(pendingTotal)}
            </p>
          </div>
        </div>
        <div className="card-elevated machinery-border flex items-center gap-3.5 p-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100/80">
            <XCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-slate-500">
              {dict.reports.financial.rejectedExcluded}
            </p>
            <p className="mt-0.5 truncate whitespace-nowrap font-mono text-xl font-bold tracking-tight text-rose-600 tabular-nums">
              {formatETB(rejectedTotal)}
            </p>
          </div>
        </div>
      </div>

      <div className="card-elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="table-head">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.paymentId}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.trainee}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.date}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.method}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.financial.status}
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  {dict.reports.financial.amount}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[13px] text-slate-500">
                    {dict.reports.financial.empty}
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="table-row">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0f1528]">
                      {p.paymentId}
                    </td>
                    <td className="px-5 py-3.5 font-medium text-[#0f1528]">
                      <span>{p.studentName ?? p.studentSnapshot?.fullName ?? '—'}</span>
                      {p.studentStatusAtDeletion === 'COC_COMPLETED' && (
                        <span className="ml-1.5 inline-flex items-center whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {dict.reports.financial.purged}
                        </span>
                      )}
                      {p.studentStatus === 'ARCHIVED' && (
                        <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          <Archive className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          <span>{dict.enums.status.ARCHIVED}</span>
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                      {p.paymentDate}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {translatePaymentMethod(dict, p.paymentMethod)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusPill status={p.verificationStatus} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#0f1528] tabular-nums">
                      {formatETB(p.paidAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
