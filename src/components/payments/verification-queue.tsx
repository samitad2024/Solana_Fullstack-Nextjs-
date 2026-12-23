'use client';

import { useCallback, useMemo, useOptimistic, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock, FileText, Image as ImageIcon, Printer, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Payment, PaymentProof, UserRole } from '@/domain/entities';
import { formatETB, Money } from '@/lib/format/money';
import { rejectPaymentAction, verifyPaymentAction } from '@/server/actions/payment-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/status-pill';
import {
  PAYMENT_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PaymentDetailDialog,
} from './payment-detail-dialog';
import { ProofPreviewDialog } from './proof-preview-dialog';

interface VerificationQueueProps {
  initialPayments: Payment[];
  role: UserRole;
  currentUserId: string;
}

export function VerificationQueue({
  initialPayments,
  role,
  currentUserId,
}: VerificationQueueProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [optimisticPayments, removeOptimistic] = useOptimistic(
    initialPayments,
    (state, removedId: string) => state.filter((p) => p.id !== removedId),
  );

  const [verifyTarget, setVerifyTarget] = useState<Payment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null);
  const [rejectReason, setRejectReason] = useState('');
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
        toast.error(res.error);
        router.refresh();
        return;
      }
      toast.success(
        `Payment ${target.paymentId} verified — ${formatETB(target.paidAmount)} applied to ${target.studentCode ?? 'trainee'}.`,
      );
      router.refresh();
    });
  }

  function handleConfirmReject() {
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
      toast.error('Rejection reason must be between 5 and 500 characters.');
      return;
    }
    const target = rejectTarget;
    setRejectTarget(null);
    setRejectReason('');

    startTransition(async () => {
      removeOptimistic(target.id);
      const res = await rejectPaymentAction(target.id, trimmed);
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
        return;
      }
      toast.success(`Payment ${target.paymentId} rejected: ${trimmed}`);
      router.refresh();
    });
  }

  return (
    <>
      <div className={detailTarget ? 'no-print space-y-5' : 'space-y-5'}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Verification Queue</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {role === 'SUPER_ADMIN'
                ? 'Pending payments awaiting Super Administrator verification (newest first)'
                : 'Your submitted payments awaiting Super Administrator verification'}
            </p>
          </div>

          {optimisticPayments.length > 0 && (
            <div className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs shadow-xs">
              <div className="flex items-center gap-1.5 text-amber-700">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-semibold">{optimisticPayments.length} pending</span>
              </div>
              <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatETB(totalPendingAmount)}
              </span>
            </div>
          )}
        </div>

        {optimisticPayments.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No payments awaiting verification"
            description="All submitted installment payments have been reviewed."
          />
        ) : (
          <div className="space-y-3.5">
            {optimisticPayments.map((p) => (
              <article
                key={p.id}
                className="card-minimal overflow-hidden transition-colors hover:border-slate-300"
              >
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                          {p.paymentId}
                        </span>
                        <StatusPill status={p.verificationStatus} />
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {PAYMENT_CATEGORY_LABELS[p.paymentCategory] ?? p.paymentCategory}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-2">
                        {p.studentId ? (
                          <Link
                            href={`/students/${p.studentId}`}
                            className="text-base font-semibold text-slate-900 hover:underline"
                          >
                            {p.studentName ?? 'Trainee'}
                          </Link>
                        ) : (
                          <span className="text-base font-semibold text-slate-900">
                            {p.studentName ?? 'Trainee'}
                          </span>
                        )}
                        <span className="font-mono text-xs text-slate-500">
                          {p.studentCode ?? '—'}
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Amount Paid
                      </p>
                      <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {formatETB(p.paidAmount)}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs sm:grid-cols-4">
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500">Method &amp; TX</dt>
                      <dd className="mt-0.5 truncate font-medium text-slate-800">
                        {PAYMENT_METHOD_LABELS[p.paymentMethod] ?? p.paymentMethod}
                        {p.transactionNumber ? (
                          <span className="ml-1 font-mono text-[11px] text-slate-500">
                            · {p.transactionNumber}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500">Payer / Account</dt>
                      <dd className="mt-0.5 truncate text-slate-800">
                        <span className="font-medium">{p.payerName}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({p.paidAccount})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium text-slate-500">Payment Date</dt>
                      <dd className="mt-0.5 font-mono text-slate-800">{p.paymentDate}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] font-medium text-slate-500">Recorded By</dt>
                      <dd className="mt-0.5 truncate text-slate-800">
                        {p.recordedByName ?? 'Operator'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget({ payment: p, autoPrint: false })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Payment detail</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailTarget({ payment: p, autoPrint: true })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Print</span>
                      </button>

                      {p.proofs[0] && (
                        <button
                          type="button"
                          onClick={() => setPreviewTarget({ paymentId: p.id, proof: p.proofs[0]! })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>View proof</span>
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => setVerifyTarget(p)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Verify</span>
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
        title={`Verify payment ${verifyTarget?.paymentId ?? ''}?`}
        description={
          verifyTarget
            ? `${formatETB(verifyTarget.paidAmount)} will be applied to ${verifyTarget.studentName ?? 'trainee'} (${verifyTarget.studentCode ?? '—'}).${verifyTarget.recordedBy === currentUserId
                ? ' Note: You recorded this payment yourself (self-verification will be flagged in the audit log).'
                : ''
              }`
              ? `${formatETB(verifyTarget.paidAmount)} will be applied to ${verifyTarget.studentName ?? 'trainee'} (${verifyTarget.studentCode ?? '—'}).${verifyTarget.recordedBy === currentUserId
                ? ' Note: You recorded this payment yourself (self-verification will be flagged in the audit log).'
                : ''
              }`
              : ''
        }
        confirmLabel="Confirm Verify"
        isPending={isPending}
        onConfirm={handleConfirmVerify}
        onCancel={() => setVerifyTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={`Reject payment ${rejectTarget?.paymentId ?? ''}?`}
        description="Rejection is terminal and moves no money. Provide a reason (5–500 characters)."
        confirmLabel="Confirm Reject"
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
            placeholder="Enter rejection reason (5–500 characters)…"
            className="w-full rounded-lg border border-slate-300 p-2 text-xs"
          />
          <p className="mt-1 text-right font-mono text-[11px] text-slate-500">
            {rejectReason.trim().length}/500
          </p>
        </div>
      </ConfirmDialog>

      <ProofPreviewDialog
        paymentId={previewTarget?.paymentId ?? ''}
        proof={previewTarget?.proof ?? null}
        onClose={() => setPreviewTarget(null)}
      />
    </>
  );
}
