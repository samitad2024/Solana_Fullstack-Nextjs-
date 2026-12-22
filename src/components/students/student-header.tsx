'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Award, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { Student, UserRole } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { formatETB, Money } from '@/lib/format/money';
import { updateStudentStatusAction } from '@/server/actions/student-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StatusPill } from '@/components/ui/status-pill';

export function StudentHeader({ student, role }: { student: Student; role: UserRole }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const targetStatus = student.status === 'COC_READY' ? 'ACTIVE' : 'COC_READY';
  const hasOutstanding = Money.gt(student.remainingBalance, Money.zero());
  const hasPending = Money.gt(student.pendingPaidAmount, Money.zero());

  function handleStatusConfirm() {
    startTransition(async () => {
      const res = await updateStudentStatusAction(student.id, {
        status: targetStatus,
        ...(targetStatus === 'COC_READY' && (hasOutstanding || hasPending)
          ? { acknowledgeOutstandingBalance: true }
          : {}),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Trainee ${student.studentId} moved to ${targetStatus}.`);
      setConfirmOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="card-minimal p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/students"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to roster</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900">{getStudentFullName(student)}</h1>
            <StatusPill status={student.status} />
          </div>
          <p className="mt-1 font-mono text-xs text-slate-500">
            {student.studentId} · {student.machineryCategory}
            {student.licenseType ? ` (${student.licenseType})` : ''}
            {student.program ? ` · ${student.program}` : ''}
          </p>
        </div>

        {role === 'SUPER_ADMIN' && (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            {targetStatus === 'COC_READY' ? (
              <Award className="h-4 w-4 text-violet-600" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4 text-blue-600" aria-hidden="true" />
            )}
            <span>
              {targetStatus === 'COC_READY' ? 'Move to COC Ready' : 'Revert to Active'}
            </span>
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={
          targetStatus === 'COC_READY'
            ? `Move ${student.studentId} to COC Ready?`
            : `Revert ${student.studentId} to Active?`
        }
        description={
          targetStatus === 'COC_READY' && (hasOutstanding || hasPending)
            ? `Warning: Trainee still has ${formatETB(student.remainingBalance)} remaining (${formatETB(student.pendingPaidAmount)} pending). Confirm to proceed.`
            : `Confirm lifecycle status change for ${getStudentFullName(student)}.`
        }
        isPending={isPending}
        onConfirm={handleStatusConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

