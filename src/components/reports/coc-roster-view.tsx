'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileDown, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { generateCOCRosterPdf } from '@/lib/export/coc-roster-pdf';
import { formatETB } from '@/lib/format/money';
import { purgeStudentsAction } from '@/server/actions/student-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface COCRosterViewProps {
  candidates: Student[];
  fromDate: string;
  toDate: string;
  category: string;
  generatedBy: string;
}

export function COCRosterView({
  candidates,
  fromDate,
  toDate,
  category,
  generatedBy,
}: COCRosterViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? candidates.map((c) => c.id) : []);
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleDownloadPdf() {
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

  function handleConfirmPurge() {
    if (confirmPhrase !== 'PURGE') {
      toast.error('Type PURGE literally to confirm.');
      return;
    }
    startTransition(async () => {
      const res = await purgeStudentsAction({
        studentIds: selectedIds,
        confirmation: 'PURGE',
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `${res.data.count} candidate(s) purged from active roster; payment history permanently retained.`,
      );
      setSelectedIds([]);
      setConfirmPhrase('');
      setPurgeOpen(false);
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
              setConfirmPhrase('');
              setPurgeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Purge Selected</span>
          </button>
        </div>
      </div>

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
              <th scope="col" className="px-4 py-3">Code</th>
              <th scope="col" className="px-4 py-3">Full Name</th>
              <th scope="col" className="px-4 py-3">Category</th>
              <th scope="col" className="px-4 py-3 text-right">Remaining</th>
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
                  <td className="px-4 py-3 font-semibold text-slate-900">{getStudentFullName(c)}</td>
                  <td className="px-4 py-3">{c.machineryCategory}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatETB(c.remainingBalance)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={purgeOpen}
        title={`Purge ${selectedIds.length} completed candidate(s)?`}
        description="Trainee records will be removed from the active roster, and their payment history will be permanently retained. Type PURGE to confirm."
        confirmLabel="Confirm Purge"
        variant="destructive"
        isPending={isPending}
        onConfirm={handleConfirmPurge}
        onCancel={() => setPurgeOpen(false)}
      >
        <input
          type="text"
          value={confirmPhrase}
          onChange={(e) => setConfirmPhrase(e.target.value)}
          placeholder="Type PURGE"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
        />
      </ConfirmDialog>
    </div>
  );
}

