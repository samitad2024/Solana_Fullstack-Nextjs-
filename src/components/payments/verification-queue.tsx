'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Image as ImageIcon, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Payment, PaymentProof, UserRole } from '@/domain/entities';
import { formatETB } from '@/lib/format/money';
import { rejectPaymentAction, verifyPaymentAction } from '@/server/actions/payment-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/status-pill';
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
  const [previewTarget, setPreviewTarget] = useState<{
    paymentId: string;
    proof: PaymentProof;
  } | null>(null);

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
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Verification Queue</h1>
        <p className="text-xs text-slate-500">
          {role === 'SUPER_ADMIN'
            ? 'Pending payments awaiting Super Administrator verification (newest first)'
            : 'Your submitted payments awaiting Super Administrator verification'}
        </p>
      </div>

      {optimisticPayments.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No payments awaiting verification"
          description="All submitted installment payments have been reviewed."
        />
      ) : (
        <div className="space-y-3">
          {optimisticPayments.map((p) => (
            <div
              key={p.id}
              className="card-minimal flex flex-wrap items-center justify-between gap-4 p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">{p.paymentId}</span>
                  <StatusPill status={p.verificationStatus} />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {p.studentName ?? 'Trainee'}{' '}
                  <span className="font-mono text-xs text-slate-500">({p.studentCode ?? '—'})</span>
                </p>
                <p className="font-mono text-xs text-slate-600">
                  {p.paymentMethod}
                  {p.transactionNumber ? ` · TX: ${p.transactionNumber}` : ''} · Date:{' '}
                  {p.paymentDate} · Recorded by {p.recordedByName ?? 'Operator'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-base font-bold text-slate-900">
                  {formatETB(p.paidAmount)}
                </span>

                {p.proofs[0] ? (
                  <button
                    type="button"
                    onClick={() => setPreviewTarget({ paymentId: p.id, proof: p.proofs[0]! })}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View proof</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">No proof</span>
                )}

                {role === 'SUPER_ADMIN' && (
                  <>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setVerifyTarget(p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setRejectReason('');
                        setRejectTarget(p);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reject</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(verifyTarget)}
        title={`Verify payment ${verifyTarget?.paymentId ?? ''}?`}
        description={
          verifyTarget
            ? `${formatETB(verifyTarget.paidAmount)} will be applied to ${verifyTarget.studentName ?? 'trainee'} (${verifyTarget.studentCode ?? '—'}).${
                verifyTarget.recordedBy === currentUserId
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
    </div>
  );
}
