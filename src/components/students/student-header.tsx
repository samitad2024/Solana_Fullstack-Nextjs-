'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowLeft, Award, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import type { Student, UserRole } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatAddisDate, formatAddisDateTime } from '@/lib/format/date';
import { formatETB, Money } from '@/lib/format/money';
import {
  translateErrorMessage,
  translateGender,
  translateMachinery,
  translateStatus,
} from '@/lib/i18n/helpers';
import { updateStudentStatusAction } from '@/server/actions/student-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LinkPendingIcon } from '@/components/ui/link-pending-indicator';
import { StatusPill } from '@/components/ui/status-pill';

export function StudentHeader({ student, role }: { student: Student; role: UserRole }) {
  const { dict, fmt } = useI18n();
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
        toast.error(translateErrorMessage(dict, res.error));
        return;
      }
      toast.success(
        fmt(dict.students.header.movedToast, {
          code: student.studentId,
          status: translateStatus(dict, targetStatus),
        }),
      );
      setConfirmOpen(false);
    });
  }

  return (
    <div className="card-elevated p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/students"
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-[#0f1528]"
          >
            <LinkPendingIcon spinnerClassName="h-3.5 w-3.5">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </LinkPendingIcon>
            <span>{dict.students.header.backToRoster}</span>
          </Link>
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <h1 className="page-title">{getStudentFullName(student)}</h1>
            <StatusPill status={student.status} />
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="rounded-md bg-[#f4f6fb] px-2 py-0.5 font-mono font-semibold text-[#0f1528]">
              {student.studentId}
            </span>
            <span>·</span>
            <span>{translateGender(dict, student.gender)}</span>
            {student.machineryCategory ? (
              <>
                <span>·</span>
                <span className="font-medium text-slate-700">
                  {translateMachinery(dict, student.machineryCategory)}
                </span>
              </>
            ) : null}
            {student.licenseType ? (
              <>
                <span>·</span>
                <span>{student.licenseType}</span>
              </>
            ) : null}
            {student.program ? (
              <>
                <span>·</span>
                <span>{student.program}</span>
              </>
            ) : null}
            <span>·</span>
            <span
              className="font-mono text-slate-600"
              title={formatAddisDateTime(student.registeredAt)}
            >
              {fmt(dict.students.header.registeredOn, {
                date: formatAddisDate(student.registeredAt),
              })}
            </span>
            {student.createdByName ? (
              <span className="text-slate-500">
                {fmt(dict.students.header.registeredBy, { name: student.createdByName })}
              </span>
            ) : null}
            {student.status === 'ARCHIVED' && student.archivedAt ? (
              <>
                <span>·</span>
                <span className="font-mono text-slate-600">
                  {fmt(dict.students.header.archivedOn, {
                    date: formatAddisDate(student.archivedAt),
                  })}
                </span>
              </>
            ) : null}
          </p>
        </div>

        {role === 'SUPER_ADMIN' && (
          <button type="button" onClick={() => setConfirmOpen(true)} className="btn-secondary h-9">
            {targetStatus === 'COC_READY' ? (
              <Award className="h-4 w-4 text-[#5138ee]" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4 text-blue-600" aria-hidden="true" />
            )}
            <span>
              {targetStatus === 'COC_READY'
                ? dict.students.header.moveToCocReady
                : dict.students.header.revertToActive}
            </span>
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={
          targetStatus === 'COC_READY'
            ? fmt(dict.students.header.confirmMoveTitle, { code: student.studentId })
            : fmt(dict.students.header.confirmRevertTitle, { code: student.studentId })
        }
        description={
          targetStatus === 'COC_READY' && (hasOutstanding || hasPending)
            ? fmt(dict.students.header.outstandingWarning, {
                remaining: formatETB(student.remainingBalance),
                pending: formatETB(student.pendingPaidAmount),
              })
            : fmt(dict.students.header.confirmStatusChange, {
                name: getStudentFullName(student),
              })
        }
        isPending={isPending}
        onConfirm={handleStatusConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
