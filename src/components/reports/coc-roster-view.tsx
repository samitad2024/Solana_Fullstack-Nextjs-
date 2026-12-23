'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { generateCOCRosterPdf } from '@/lib/export/coc-roster-pdf';
import { formatETB } from '@/lib/format/money';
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">COC Candidate Roster</h1>
          <p className="text-xs text-slate-500">
            {candidates.length} COC-ready candidate(s) · {selectedIds.length} selected
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || isPending}
            onClick={() => {
              setArchiveNote('');
              setArchiveOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
          >
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Archive Selected</span>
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

      <form onSubmit={handleApplyFilter} className="card-minimal flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">COC From</label>
          <input
            type="date"
            value={filterFrom}
            onChange={(e) => setFilterFrom(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">COC To</label>
          <input
            type="date"
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Category</label>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
          >
            <option value="ALL">All Categories</option>
            <option value="Excavator">Excavator</option>
            <option value="Bulldozer">Bulldozer</option>
            <option value="Wheel Loader">Wheel Loader</option>
            <option value="Crane">Crane</option>
            <option value="Grader">Grader</option>
            <option value="Forklift">Forklift</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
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
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        )}
      </form>

      <div className="card-minimal overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all candidates"
                  checked={candidates.length > 0 && selectedIds.length === candidates.length}
                  onChange={(e) => toggleAll(e.target.checked)}
                />
              </th>
              <th scope="col" className="px-4 py-3">
                Code
              </th>
              <th scope="col" className="px-4 py-3">
                Full Name
              </th>
              <th scope="col" className="px-4 py-3">
                Category
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Remaining
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {candidates.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No COC-ready candidates in this range.
                </td>
              </tr>
            ) : (
              candidates.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.studentId}`}
                      checked={selectedIds.includes(c.id)}
                      onChange={() => toggleOne(c.id)}
                    />
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold">{c.studentId}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {getStudentFullName(c)}
                  </td>
                  <td className="px-4 py-3">{c.machineryCategory}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatETB(c.remainingBalance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
          <ul className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-amber-950">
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
            <ul className="max-h-32 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              {selectedCandidates.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-900">{getStudentFullName(c)}</span>
                  <span className="font-mono text-[11px] text-slate-500">{c.studentId}</span>
                </li>
              ))}
            </ul>
          )}

          <div>
            <label htmlFor="archive-note" className="block font-semibold text-slate-700">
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
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs"
            />
            <p className="mt-0.5 text-right font-mono text-[11px] text-slate-500">
              {archiveNote.trim().length}/500
            </p>
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
