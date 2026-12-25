'use client';

import { useCallback, useMemo, useOptimistic, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Pencil,
  Printer,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Payment, PaymentProof, UserRole } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatETB, Money } from '@/lib/format/money';
import {
  translateErrorMessage,
  translatePaymentCategory,
  translatePaymentMethod,
} from '@/lib/i18n/helpers';
import { rejectPaymentAction, verifyPaymentAction } from '@/server/actions/payment-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkPendingSpinner } from '@/components/ui/link-pending-indicator';
import { StatusPill } from '@/components/ui/status-pill';
import { EditPaymentDialog } from './edit-payment-dialog';
import { PaymentDetailDialog } from './payment-detail-dialog';
import { ProofPreviewDialog } from './proof-preview-dialog';

interface VerificationQueueProps {
  initialPayments: Payment[];
  role: UserRole;
  currentUserId: string;
  todayDate: string;
}

export function VerificationQueue({
  initialPayments,
  role,
  currentUserId,
  todayDate,
}: VerificationQueueProps) {
  const { dict, fmt } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [optimisticPayments, removeOptimistic] = useOptimistic(
    initialPayments,
    (state, removedId: string) => state.filter((p) => p.id !== removedId),
  );

  const [verifyTarget, setVerifyTarget] = useState<Payment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [editTarget, setEditTarget] = useState<Payment | null>(null);
  const [detailTarget, setDetailTarget] = useState<{
    payment: Payment;
    autoPrint: boolean;
  } | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    paymentId: string;
    proof: PaymentProof;
  } | null>(null);

  const handleAutoPrintDone = useCallback(() => {
    setDetailTarget((prev) => (prev ? { ...prev, autoPrint: false } : null));
  }, []);

  const totalPendingAmount = useMemo(
    () => optimisticPayments.reduce((acc, p) => Money.add(acc, p.paidAmount), Money.zero()),
    [optimisticPayments],
  );

  function handleConfirmVerify() {
    if (!verifyTarget) return;
    const target = verifyTarget;
    setVerifyTarget(null);

    startTransition(async () => {
      removeOptimistic(target.id);
      const res = await verifyPaymentAction(target.id);
      if (!res.ok) {
        toast.error(translateErrorMessage(dict, res.error));
        router.refresh();
        return;
      }
      toast.success(
        fmt(dict.payments.verifiedToast, {
          paymentId: target.paymentId,
          amount: formatETB(target.paidAmount),
          code: target.studentCode ?? dict.common.trainee,
        }),
      );
    });
  }

  function handleConfirmReject() {
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      toast.error(dict.errors.rejectionLength);
      return;
    }
    const target = rejectTarget;
    setRejectTarget(null);
    setRejectReason('');

    startTransition(async () => {
      removeOptimistic(target.id);
      const res = await rejectPaymentAction(target.id, trimmed);
      if (!res.ok) {
        toast.error(translateErrorMessage(dict, res.error));
        router.refresh();
        return;
      }
      toast.success(
        fmt(dict.payments.rejectedToast, {
          paymentId: target.paymentId,
          reason: trimmed,
        }),
      );
    });
  }

  return (
    <>
      <div className={detailTarget ? 'no-print space-y-5' : 'space-y-5'}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="page-title">{dict.payments.verificationTitle}</h1>
            <p className="page-subtitle">
              {role === 'SUPER_ADMIN'
                ? dict.payments.verificationSubtitleAdmin
                : dict.payments.verificationSubtitleSub}
            </p>
          </div>

          {optimisticPayments.length > 0 && (
            <div className="card-elevated inline-flex items-center gap-3.5 self-start px-4 py-2.5 text-xs sm:self-auto">
              <div className="flex items-center gap-2 text-amber-700">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-50 ring-1 ring-amber-200/80">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="font-semibold">
                  {fmt(dict.payments.pendingCount, { count: optimisticPayments.length })}
                </span>
              </div>
              <span className="h-4 w-px bg-[#e6eaf2]" aria-hidden="true" />
              <span className="font-mono text-[13px] font-bold text-[#0f1528] tabular-nums">
                {formatETB(totalPendingAmount)}
              </span>
            </div>
          )}
        </div>

        {optimisticPayments.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title={dict.payments.emptyTitle}
            description={dict.payments.emptyDescription}
          />
        ) : (
          <div className="space-y-4">
            {optimisticPayments.map((p) => (
              <article
                key={p.id}
                className="card-elevated machinery-border overflow-hidden"
              >
                <div className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#f4f6fb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#0f1528]">
                          {p.paymentId}
                        </span>
                        <StatusPill status={p.verificationStatus} />
                        <span className="rounded-full border border-[#e6eaf2] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {translatePaymentCategory(dict, p.paymentCategory)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2">
                        {p.studentId ? (
                          <Link
                            href={`/students/${p.studentId}`}
                            className="inline-flex items-center gap-1.5 text-base font-bold text-[#0f1528] transition hover:text-[#5138ee] hover:underline"
                          >
                            <span>{p.studentName ?? dict.common.trainee}</span>
                            <LinkPendingSpinner className="h-3.5 w-3.5 text-[#5138ee]" />
                          </Link>
                        ) : (
                          <span className="text-base font-bold text-[#0f1528]">
                            {p.studentName ?? dict.common.trainee}
                          </span>
                        )}
                        <span className="font-mono text-xs text-slate-400">
                          {p.studentCode ?? '—'}
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                        {dict.payments.amountPaid}
                      </p>
                      <p className="mt-0.5 font-mono text-xl font-bold tracking-tight text-[#0f1528] tabular-nums">
                        {formatETB(p.paidAmount)}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-4 rounded-xl border border-[#eef2f6] bg-[#f8f9fc] px-4 py-3 text-xs sm:grid-cols-4">
                    <div className="min-w-0">
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-400">
                        {dict.payments.methodTx}
                      </dt>
                      <dd className="mt-1 truncate font-semibold text-[#0f1528]">
                        {translatePaymentMethod(dict, p.paymentMethod)}
                        {p.transactionNumber ? (
                          <span className="ml-1 font-mono text-[11px] font-normal text-slate-500">
                            · {p.transactionNumber}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-400">
                        {dict.payments.payerAccount}
                      </dt>
                      <dd className="mt-1 truncate text-[#0f1528]">
                        <span className="font-semibold">{p.payerName}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({p.paidAccount})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-400">
                        {dict.payments.paymentDate}
                      </dt>
                      <dd className="mt-1 font-mono font-medium text-[#0f1528]">{p.paymentDate}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-slate-400">
                        {dict.payments.recordedBy}
                      </dt>
                      <dd className="mt-1 truncate font-medium text-[#0f1528]">
                        {p.recordedByName ?? dict.common.operator}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#eef2f6] pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget({ payment: p, autoPrint: false })}
                        className="btn-secondary h-8 px-3 py-0"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>{dict.payments.paymentDetail}</span>
                      </button>

                      {(role === 'SUPER_ADMIN' || p.recordedBy === currentUserId) && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setEditTarget(p)}
                          className="btn-secondary h-8 px-3 py-0"
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>{dict.payments.edit}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDetailTarget({ payment: p, autoPrint: true })}
                        className="btn-secondary h-8 px-3 py-0"
                      >
                        <Printer className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>{dict.payments.print}</span>
                      </button>

                      {p.proofs[0] && (
                        <button
                          type="button"
                          onClick={() => setPreviewTarget({ paymentId: p.id, proof: p.proofs[0]! })}
                          className="btn-secondary h-8 px-3 py-0"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>{dict.payments.viewProof}</span>
                        </button>
                      )}
                    </div>

                    {role === 'SUPER_ADMIN' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setRejectReason('');
                            setRejectTarget(p);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{dict.payments.reject}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setVerifyTarget(p)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-[0_2px_6px_rgba(5,150,105,0.25)] transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{dict.payments.verify}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <PaymentDetailDialog
        payment={detailTarget?.payment ?? null}
        role={role}
        currentUserId={currentUserId}
        autoPrint={detailTarget?.autoPrint ?? false}
        disableEscape={Boolean(previewTarget)}
        onAutoPrintDone={handleAutoPrintDone}
        onViewProof={(paymentId, proof) => setPreviewTarget({ paymentId, proof })}
        onEdit={(payment) => {
          setDetailTarget(null);
          setEditTarget(payment);
        }}
        onVerify={(payment) => {
          setDetailTarget(null);
          setVerifyTarget(payment);
        }}
        onReject={(payment) => {
          setDetailTarget(null);
          setRejectReason('');
          setRejectTarget(payment);
        }}
        onClose={() => setDetailTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(verifyTarget)}
        title={fmt(dict.payments.verifyConfirmTitle, {
          paymentId: verifyTarget?.paymentId ?? '',
        })}
        description={
          verifyTarget
            ? fmt(dict.payments.verifyConfirmDescription, {
                amount: formatETB(verifyTarget.paidAmount),
                name: verifyTarget.studentName ?? dict.common.trainee,
                code: verifyTarget.studentCode ?? '—',
                selfNote:
                  verifyTarget.recordedBy === currentUserId ? dict.payments.selfVerifyNote : '',
              })
            : ''
        }
        confirmLabel={dict.payments.confirmVerify}
        isPending={isPending}
        onConfirm={handleConfirmVerify}
        onCancel={() => setVerifyTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={fmt(dict.payments.rejectConfirmTitle, {
          paymentId: rejectTarget?.paymentId ?? '',
        })}
        description={dict.payments.rejectConfirmDescription}
        confirmLabel={dict.payments.confirmReject}
        variant="destructive"
        isPending={isPending}
        onConfirm={handleConfirmReject}
        onCancel={() => setRejectTarget(null)}
      >
        <div>
          <textarea
            rows={3}
            maxLength={500}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder={dict.payments.rejectReasonPlaceholder}
            className="input-field w-full p-2.5 text-xs"
          />
          <p className="mt-1 text-right font-mono text-[11px] text-slate-400">
            {rejectReason.trim().length}/500
          </p>
        </div>
      </ConfirmDialog>

      <ProofPreviewDialog
        paymentId={previewTarget?.paymentId ?? ''}
        proof={previewTarget?.proof ?? null}
        onClose={() => setPreviewTarget(null)}
      />

      <EditPaymentDialog
        payment={editTarget}
        todayDate={todayDate}
        onClose={() => setEditTarget(null)}
      />
    </>
  );
}
