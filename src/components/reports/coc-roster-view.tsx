'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Archive, ChevronDown, FileDown, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { generateCOCRosterPdf } from '@/lib/export/coc-roster-pdf';
import { formatETB, Money } from '@/lib/format/money';
import { translateErrorMessage, translateMachinery } from '@/lib/i18n/helpers';
import { logExportAction } from '@/server/actions/report-actions';
import { archiveStudentsAction } from '@/server/actions/student-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface COCRosterViewProps {
  candidates: Student[];
  fromDate: string;
  toDate: string;
  category: string;
  generatedBy: string;
  filterError?: string | null;
}

export function COCRosterView({
  candidates,
  fromDate,
  toDate,
  category,
  generatedBy,
  filterError = null,
}: COCRosterViewProps) {
  const { locale, dict, fmt } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isFilterPending, startFilterTransition] = useTransition();
  const [isExporting, setIsExporting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveNote, setArchiveNote] = useState('');
  const [acknowledgeBalance, setAcknowledgeBalance] = useState(false);

  const [filterFrom, setFilterFrom] = useState(fromDate);
  const [filterTo, setFilterTo] = useState(toDate);
  const [filterCategory, setFilterCategory] = useState(category || 'ALL');

  const selectedCandidates = candidates.filter((c) => selectedIds.includes(c.id));
  const selectedWithBalanceIssues = selectedCandidates.filter(
    (c) =>
      Money.gt(c.remainingBalance, Money.zero()) || Money.gt(c.pendingPaidAmount, Money.zero()),
  );
  const needsBalanceAck = selectedWithBalanceIssues.length > 0;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? candidates.map((c) => c.id) : []);
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleApplyFilter(e: React.FormEvent) {
    e.preventDefault();
    if (filterFrom && filterTo && filterFrom > filterTo) {
      toast.error(dict.errors.fromAfterTo);
      return;
    }
    const sp = new URLSearchParams();
    if (filterFrom) sp.set('fromDate', filterFrom);
    if (filterTo) sp.set('toDate', filterTo);
    if (filterCategory && filterCategory !== 'ALL') sp.set('category', filterCategory);
    const qs = sp.toString();
    startFilterTransition(() => {
      router.replace(qs ? `/reports/coc-roster?${qs}` : '/reports/coc-roster');
    });
  }

  async function handleDownloadPdf() {
    setIsExporting(true);
    try {
      const auditRes = await logExportAction('COC_ROSTER', {
        fromDate: fromDate || null,
        toDate: toDate || null,
        category: category || 'ALL',
        candidateCount: candidates.length,
      });
      if (!auditRes.ok) {
        toast.error(translateErrorMessage(dict, auditRes.error));
        return;
      }

      await generateCOCRosterPdf({
        organization: 'Solana Machinery Rentals and License Center',
        reportTitle: 'Official Candidate Roster - COC Ready Evaluation',
        generatedAt: new Date().toISOString(),
        generatedBy,
        filterDateRange:
          fromDate || toDate ? `${fromDate || 'Start'} to ${toDate || 'Present'}` : 'All',
        categoryFilter: category || 'ALL',
        candidateCount: candidates.length,
        candidates,
      });
      toast.success(dict.reports.cocRoster.pdfDownloaded);
    } finally {
      setIsExporting(false);
    }
  }

  function handleConfirmArchive() {
    if (selectedIds.length === 0) return;
    if (needsBalanceAck && !acknowledgeBalance) return;

    const trimmedNote = archiveNote.trim();
    startTransition(async () => {
      const res = await archiveStudentsAction({
        studentIds: selectedIds,
        ...(trimmedNote ? { note: trimmedNote } : {}),
        ...(needsBalanceAck && acknowledgeBalance ? { acknowledgeOutstandingBalance: true } : {}),
      });
      if (!res.ok) {
        toast.error(translateErrorMessage(dict, res.error));
        return;
      }
      toast.success(fmt(dict.reports.cocRoster.archivedToast, { count: res.data.count }));
      setSelectedIds([]);
      setArchiveNote('');
      setAcknowledgeBalance(false);
      setArchiveOpen(false);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{dict.reports.cocRoster.title}</h1>
          <p className="page-subtitle">
            {fmt(dict.reports.cocRoster.subtitle, {
              total: candidates.length,
              selected: selectedIds.length,
            })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isExporting}
            onClick={handleDownloadPdf}
            title={locale === 'am' ? dict.common.pdfEnglishOnlyNote : undefined}
            className="btn-primary h-10"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{dict.common.downloadPdf}</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || isPending}
            onClick={() => {
              setArchiveNote('');
              setAcknowledgeBalance(false);
              setArchiveOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dict.reports.cocRoster.archiveSelected}</span>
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

      <form onSubmit={handleApplyFilter} className="card-elevated flex flex-wrap items-end gap-3.5 p-4">
        <div>
          <label htmlFor="coc-from-date" className="field-label">
            {dict.reports.cocRoster.cocFrom}
          </label>
          <input
            id="coc-from-date"
            name="fromDate"
            type="date"
            value={filterFrom}
            onChange={(e) => setFilterFrom(e.target.value)}
            className="input-field mt-1.5 h-9 px-3 font-mono text-xs"
          />
        </div>
        <div>
          <label htmlFor="coc-to-date" className="field-label">
            {dict.reports.cocRoster.cocTo}
          </label>
          <input
            id="coc-to-date"
            name="toDate"
            type="date"
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
            className="input-field mt-1.5 h-9 px-3 font-mono text-xs"
          />
        </div>
        <div>
          <label htmlFor="coc-category" className="field-label">
            {dict.reports.cocRoster.category}
          </label>
          <div className="relative mt-1.5">
            <select
              id="coc-category"
              name="category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="input-field h-9 appearance-none pl-3 pr-8 text-xs font-semibold"
            >
              <option value="ALL">{dict.reports.cocRoster.allCategories}</option>
              <option value="Excavator">{dict.enums.machinery.Excavator}</option>
              <option value="Bulldozer">{dict.enums.machinery.Bulldozer}</option>
              <option value="Wheel Loader">{dict.enums.machinery['Wheel Loader']}</option>
              <option value="Crane">{dict.enums.machinery.Crane}</option>
              <option value="Grader">{dict.enums.machinery.Grader}</option>
              <option value="Forklift">{dict.enums.machinery.Forklift}</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
          </div>
        </div>
        <button type="submit" disabled={isFilterPending} className="btn-primary h-9 px-4 text-xs">
          {isFilterPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          <span>{dict.common.apply}</span>
        </button>
        {(fromDate || toDate || (category && category !== 'ALL')) && (
          <button
            type="button"
            disabled={isFilterPending}
            onClick={() => {
              setFilterFrom('');
              setFilterTo('');
              setFilterCategory('ALL');
              startFilterTransition(() => {
                router.replace('/reports/coc-roster');
              });
            }}
            className="btn-secondary h-9"
          >
            {dict.common.reset}
          </button>
        )}
      </form>

      <div
        className={`card-elevated overflow-hidden transition-opacity ${
          isFilterPending ? 'opacity-65' : 'opacity-100'
        }`}
        aria-busy={isFilterPending}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="table-head">
              <tr>
                <th scope="col" className="w-12 px-5 py-3.5">
                  <input
                    type="checkbox"
                    aria-label={dict.reports.cocRoster.selectAllAria}
                    checked={candidates.length > 0 && selectedIds.length === candidates.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#5138ee]"
                  />
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.cocRoster.code}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.cocRoster.fullName}
                </th>
                <th scope="col" className="px-5 py-3.5">
                  {dict.reports.cocRoster.category}
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  {dict.reports.cocRoster.remaining}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-slate-500">
                    {dict.reports.cocRoster.empty}
                  </td>
                </tr>
              ) : (
                candidates.map((c) => (
                  <tr key={c.id} className="table-row">
                    <td className="px-5 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={fmt(dict.reports.cocRoster.selectOneAria, {
                          code: c.studentId,
                        })}
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleOne(c.id)}
                        className="h-4 w-4 rounded border-slate-300 accent-[#5138ee]"
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0f1528]">
                      {c.studentId}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#0f1528]">
                      {getStudentFullName(c)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {translateMachinery(dict, c.machineryCategory)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        Money.isZero(c.remainingBalance) ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      <div>{formatETB(c.remainingBalance)}</div>
                      {Money.gt(c.pendingPaidAmount, Money.zero()) && (
                        <div className="mt-0.5 text-[10.5px] font-medium text-amber-600">
                          {fmt(dict.reports.cocRoster.pendingBadge, {
                            amount: formatETB(c.pendingPaidAmount),
                          })}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        title={fmt(dict.reports.cocRoster.archiveTitle, { count: selectedIds.length })}
        description={dict.reports.cocRoster.archiveDescription}
        confirmLabel={dict.reports.cocRoster.confirmArchive}
        isPending={isPending}
        confirmDisabled={needsBalanceAck && !acknowledgeBalance}
        onConfirm={handleConfirmArchive}
        onCancel={() => {
          setAcknowledgeBalance(false);
          setArchiveOpen(false);
        }}
      >
        <div className="space-y-3 text-xs">
          {needsBalanceAck && (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-rose-950"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {fmt(dict.reports.cocRoster.balanceWarningTitle, {
                      count: selectedWithBalanceIssues.length,
                    })}
                  </p>
                  <p className="text-[11.5px] leading-relaxed text-rose-900">
                    {dict.reports.cocRoster.balanceWarningBody}
                  </p>
                </div>
              </div>
              <ul className="max-h-24 space-y-1 overflow-y-auto rounded-lg border border-rose-200/80 bg-white/80 px-2.5 py-2 font-mono text-[11px]">
                {selectedWithBalanceIssues.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.studentId}</span>
                    <span className="text-right text-rose-700">
                      {Money.gt(c.remainingBalance, Money.zero())
                        ? fmt(dict.reports.cocRoster.remainingShort, {
                            amount: formatETB(c.remainingBalance),
                          })
                        : ''}
                      {Money.gt(c.remainingBalance, Money.zero()) &&
                      Money.gt(c.pendingPaidAmount, Money.zero())
                        ? ' · '
                        : ''}
                      {Money.gt(c.pendingPaidAmount, Money.zero())
                        ? fmt(dict.reports.cocRoster.pendingBadge, {
                            amount: formatETB(c.pendingPaidAmount),
                          })
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-[11.5px] font-medium text-rose-950">
                <input
                  type="checkbox"
                  checked={acknowledgeBalance}
                  onChange={(e) => setAcknowledgeBalance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-rose-300 accent-rose-600"
                />
                <span>{dict.reports.cocRoster.acknowledgeBalanceCheckbox}</span>
              </label>
            </div>
          )}

          <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950">
            <li>
              <span className="font-semibold">{dict.reports.cocRoster.bulletRosterLabel}</span>{' '}
              {dict.reports.cocRoster.bulletRosterBody}
              <span className="font-semibold">{dict.reports.cocRoster.bulletRosterStatus}</span>
              {dict.reports.cocRoster.bulletRosterTail}
            </li>
            <li>
              <span className="font-semibold">{dict.reports.cocRoster.bulletFinanceLabel}</span>{' '}
              {dict.reports.cocRoster.bulletFinanceBody}
            </li>
            <li>
              <span className="font-semibold">{dict.reports.cocRoster.bulletReversibleLabel}</span>{' '}
              {dict.reports.cocRoster.bulletReversibleBody}
            </li>
          </ul>

          {selectedCandidates.length > 0 && (
            <ul className="max-h-32 space-y-1.5 overflow-y-auto rounded-xl border border-[#e6eaf2] bg-[#f8f9fc] p-3">
              {selectedCandidates.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0f1528]">{getStudentFullName(c)}</span>
                  <span className="font-mono text-[11px] text-slate-400">{c.studentId}</span>
                </li>
              ))}
            </ul>
          )}

          <div>
            <label htmlFor="archive-note" className="field-label">
              {dict.reports.cocRoster.archiveNoteLabel}{' '}
              <span className="font-normal text-slate-500">
                {dict.reports.cocRoster.archiveNoteHint}
              </span>
            </label>
            <textarea
              id="archive-note"
              rows={2}
              maxLength={500}
              value={archiveNote}
              onChange={(e) => setArchiveNote(e.target.value)}
              placeholder={dict.reports.cocRoster.archiveNotePlaceholder}
              className="input-field mt-1.5 w-full p-2.5 text-xs"
            />
            <p className="mt-0.5 text-right font-mono text-[11px] text-slate-400">
              {archiveNote.trim().length}/500
            </p>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
