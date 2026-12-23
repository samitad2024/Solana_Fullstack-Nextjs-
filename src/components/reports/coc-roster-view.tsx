'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ChevronDown, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { generateCOCRosterPdf } from '@/lib/export/coc-roster-pdf';
import { formatETB, Money } from '@/lib/format/money';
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
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveNote, setArchiveNote] = useState('');

  const [filterFrom, setFilterFrom] = useState(fromDate);
  const [filterTo, setFilterTo] = useState(toDate);
  const [filterCategory, setFilterCategory] = useState(category || 'ALL');

  const selectedCandidates = candidates.filter((c) => selectedIds.includes(c.id));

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
      toast.error('From date cannot be after To date.');
      return;
    }
    const sp = new URLSearchParams();
    if (filterFrom) sp.set('fromDate', filterFrom);
    if (filterTo) sp.set('toDate', filterTo);
    if (filterCategory && filterCategory !== 'ALL') sp.set('category', filterCategory);
    const qs = sp.toString();
    router.replace(qs ? `/reports/coc-roster?${qs}` : '/reports/coc-roster');
  }

  async function handleDownloadPdf() {
    const auditRes = await logExportAction('COC_ROSTER', {
      fromDate: fromDate || null,
      toDate: toDate || null,
      category: category || 'ALL',
      candidateCount: candidates.length,
    });
    if (!auditRes.ok) {
      toast.error(auditRes.error);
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
    toast.success('COC Candidate Roster PDF downloaded.');
  }

  function handleConfirmArchive() {
    if (selectedIds.length === 0) return;

    const trimmedNote = archiveNote.trim();
    startTransition(async () => {
      const res = await archiveStudentsAction({
        studentIds: selectedIds,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${res.data.count} candidate(s) archived and removed from the COC roster; records and payment history preserved.`,
      );
      setSelectedIds([]);
      setArchiveNote('');
      setArchiveOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">COC Candidate Roster</h1>
          <p className="page-subtitle">
            {candidates.length} COC-ready candidate(s) · {selectedIds.length} selected
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={handleDownloadPdf} className="btn-primary h-10">
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || isPending}
            onClick={() => {
              setArchiveNote('');
              setArchiveOpen(true);
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Archive Selected</span>
          </button>
        </div>
      </div>

      {filterError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
        >
          {filterError}
        </div>
      )}

      <form onSubmit={handleApplyFilter} className="card-elevated flex flex-wrap items-end gap-3.5 p-4">
        <div>
          <label htmlFor="coc-from-date" className="field-label">
            COC From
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
            COC To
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
            Category
          </label>
          <div className="relative mt-1.5">
            <select
              id="coc-category"
              name="category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="input-field h-9 appearance-none pl-3 pr-8 text-xs font-semibold"
            >
              <option value="ALL">All Categories</option>
              <option value="Excavator">Excavator</option>
              <option value="Bulldozer">Bulldozer</option>
              <option value="Wheel Loader">Wheel Loader</option>
              <option value="Crane">Crane</option>
              <option value="Grader">Grader</option>
              <option value="Forklift">Forklift</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
          </div>
        </div>
        <button type="submit" className="btn-primary h-9 px-4 text-xs">
          Apply
        </button>
        {(fromDate || toDate || (category && category !== 'ALL')) && (
          <button
            type="button"
            onClick={() => {
              setFilterFrom('');
              setFilterTo('');
              setFilterCategory('ALL');
              router.replace('/reports/coc-roster');
            }}
            className="btn-secondary h-9"
          >
            Reset
          </button>
        )}
      </form>

      <div className="card-elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="table-head">
              <tr>
                <th scope="col" className="w-12 px-5 py-3.5">
                  <input
                    type="checkbox"
                    aria-label="Select all candidates"
                    checked={candidates.length > 0 && selectedIds.length === candidates.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-[#5138ee]"
                  />
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Code
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Full Name
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Category
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  Remaining
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {candidates.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-slate-500">
                    No COC-ready candidates in this range.
                  </td>
                </tr>
              ) : (
                candidates.map((c) => (
                  <tr key={c.id} className="table-row">
                    <td className="px-5 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.studentId}`}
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
                    <td className="px-5 py-3.5 text-slate-600">{c.machineryCategory}</td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        Money.isZero(c.remainingBalance) ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      {formatETB(c.remainingBalance)}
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
        title={`Archive ${selectedIds.length} completed candidate(s)?`}
        description="Review what happens before archiving:"
        confirmLabel="Confirm Archive"
        isPending={isPending}
        onConfirm={handleConfirmArchive}
        onCancel={() => setArchiveOpen(false)}
      >
        <div className="space-y-3 text-xs">
          <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950">
            <li>
              <span className="font-semibold">Roster:</span> Moves selected candidate(s) out of the
              COC Candidate Roster to <span className="font-semibold">Archived</span> status.
            </li>
            <li>
              <span className="font-semibold">Financial records:</span> All payments, receipts, and
              revenue totals remain permanently preserved.
            </li>
            <li>
              <span className="font-semibold">Reversible:</span> To unarchive later, go to{' '}
              <span className="font-semibold">Active Students</span> → filter by{' '}
              <span className="font-semibold">Archived</span> → open the trainee →{' '}
              <span className="font-semibold">Move to COC Ready</span>.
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
              Archive note{' '}
              <span className="font-normal text-slate-500">(optional, logged to Audit Trail)</span>
            </label>
            <textarea
              id="archive-note"
              rows={2}
              maxLength={500}
              value={archiveNote}
              onChange={(e) => setArchiveNote(e.target.value)}
              placeholder="e.g. Completed December 2026 COC evaluation batch"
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
