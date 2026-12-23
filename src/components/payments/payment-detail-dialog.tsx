'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle2, Image as ImageIcon, Printer, X, XCircle } from 'lucide-react';
import type {
  Payment,
  PaymentCategory,
  PaymentMethod,
  PaymentProof,
  UserRole,
} from '@/domain/entities';
import { formatAddisDateTime } from '@/lib/format/date';
import { formatETB } from '@/lib/format/money';
import { StatusPill } from '@/components/ui/status-pill';

export const PAYMENT_CATEGORY_LABELS: Record<PaymentCategory, string> = {
  FIRST_ROUND: 'First Round',
  SECOND_ROUND: 'Second Round',
  EXAMINATION: 'Examination',
  ADDITIONAL: 'Additional',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  TELEBIRR: 'Telebirr',
  CBE: 'CBE',
  AWASH: 'Awash',
  DASHEN: 'Dashen',
  BANK_TRANSFER: 'Bank Transfer',
  OTHER: 'Other',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

interface PaymentDetailDialogProps {
  payment: Payment | null;
  role?: UserRole;
  currentUserId?: string;
  autoPrint?: boolean;
  disableEscape?: boolean;
  onAutoPrintDone?: () => void;
  onViewProof?: (paymentId: string, proof: PaymentProof) => void;
  onVerify?: (payment: Payment) => void;
  onReject?: (payment: Payment) => void;
  onClose: () => void;
}

export function PaymentDetailDialog({
  payment,
  role,
  currentUserId,
  autoPrint = false,
  disableEscape = false,
  onAutoPrintDone,
  onViewProof,
  onVerify,
  onReject,
  onClose,
}: PaymentDetailDialogProps) {
  const onAutoPrintDoneRef = useRef(onAutoPrintDone);
  useEffect(() => {
    onAutoPrintDoneRef.current = onAutoPrintDone;
  }, [onAutoPrintDone]);

  useEffect(() => {
    if (!payment || disableEscape) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payment, disableEscape, onClose]);

  useEffect(() => {
    if (!payment || !autoPrint) return;
    const frameId = window.requestAnimationFrame(() => {
      window.print();
      onAutoPrintDoneRef.current?.();
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [payment, autoPrint]);

  if (!payment) return null;

  const traineeName = payment.studentName ?? payment.studentSnapshot?.fullName ?? '—';
  const traineeCode = payment.studentCode ?? payment.studentSnapshot?.studentCode ?? '—';
  const machineryCategory =
    payment.machineryCategory ?? payment.studentSnapshot?.machineryCategory ?? '—';
  const isSelfRecorded = Boolean(currentUserId && payment.recordedBy === currentUserId);
  const canReview = role === 'SUPER_ADMIN' && payment.verificationStatus === 'PENDING';

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-detail-title"
    >
      <div className="print-modal-card card-minimal max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 shadow-lg">
        <div className="no-print mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="payment-detail-title" className="text-sm font-bold text-slate-900">
              Payment Detail
            </h2>
            <p className="font-mono text-[11px] text-slate-500">{payment.paymentId}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment detail"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div id="printable-payment-detail" className="space-y-4 text-xs">
          <div className="border-b border-slate-300 pb-3 text-center">
            <p className="text-sm font-bold text-slate-900">
              Solana Machinery Rentals &amp; License Center
            </p>
            <p className="text-[11px] text-slate-600">Bole Sub-City, Addis Ababa, Ethiopia</p>
            <p className="mt-1 font-mono text-xs font-bold text-slate-900">
              Payment Verification Detail · {payment.receiptNumber}
            </p>
          </div>

          {payment.verificationStatus === 'PENDING' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-center font-semibold text-amber-900">
              PENDING VERIFICATION — Not yet applied to authoritative balance
            </div>
          )}

          {canReview && isSelfRecorded && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-amber-900">
              Self-verification notice: You recorded this payment yourself (verifying it will be
              flagged in the audit log).
            </div>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-b border-slate-200 pb-4">
            <dt className="text-slate-500">Payment Code</dt>
            <dd className="text-right font-mono font-semibold text-slate-900">
              {payment.paymentId}
            </dd>

            <dt className="text-slate-500">Receipt Number</dt>
            <dd className="text-right font-mono font-semibold text-slate-900">
              {payment.receiptNumber}
            </dd>

            <dt className="text-slate-500">Status</dt>
            <dd className="text-right">
              <StatusPill status={payment.verificationStatus} />
            </dd>

            <dt className="text-slate-500">Trainee</dt>
            <dd className="text-right font-semibold text-slate-900">{traineeName}</dd>

            <dt className="text-slate-500">Trainee Code</dt>
            <dd className="text-right font-mono text-slate-800">{traineeCode}</dd>

            <dt className="text-slate-500">Machinery Category</dt>
            <dd className="text-right text-slate-800">{machineryCategory}</dd>

            <dt className="text-slate-500">Payment Category</dt>
            <dd className="text-right text-slate-800">
              {PAYMENT_CATEGORY_LABELS[payment.paymentCategory] ?? payment.paymentCategory}
            </dd>

            <dt className="text-slate-500">Payment Method</dt>
            <dd className="text-right font-medium text-slate-800">
              {PAYMENT_METHOD_LABELS[payment.paymentMethod] ?? payment.paymentMethod}
            </dd>

            <dt className="text-slate-500">Transaction Ref</dt>
            <dd className="text-right font-mono text-slate-900">
              {payment.transactionNumber ?? '—'}
            </dd>

            <dt className="text-slate-500">Payer Name</dt>
            <dd className="text-right font-medium text-slate-900">{payment.payerName}</dd>

            <dt className="text-slate-500">Paid Account / Ref</dt>
            <dd className="text-right font-mono text-slate-900">{payment.paidAccount}</dd>

            <dt className="text-slate-500">Payment Date</dt>
            <dd className="text-right font-mono text-slate-800">{payment.paymentDate}</dd>

            <dt className="text-slate-500">Amount Paid</dt>
            <dd className="text-right font-mono text-sm font-bold text-slate-900">
              {formatETB(payment.paidAmount)}
            </dd>

            <dt className="text-slate-500">Recorded Remaining Balance</dt>
            <dd className="text-right font-mono font-semibold text-slate-800">
              {formatETB(payment.remainingBalance)}
            </dd>

            <dt className="text-slate-500">Recorded By</dt>
            <dd className="text-right text-slate-800">{payment.recordedByName ?? 'Operator'}</dd>

            <dt className="text-slate-500">Recorded At</dt>
            <dd className="text-right font-mono text-slate-700">
              {formatAddisDateTime(payment.createdAt)}
            </dd>

            {payment.verifiedAt && (
              <>
                <dt className="text-slate-500">Reviewed By</dt>
                <dd className="text-right text-slate-800">
                  {payment.verifiedByName ?? 'Super Admin'} (
                  {formatAddisDateTime(payment.verifiedAt)})
                </dd>
              </>
            )}

            {payment.rejectionReason && (
              <>
                <dt className="text-slate-500">Rejection Reason</dt>
                <dd className="text-right text-red-700">{payment.rejectionReason}</dd>
              </>
            )}
          </dl>

          {payment.proofs.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Attached Proof ({payment.proofs.length})
              </p>
              <ul className="space-y-2">
                {payment.proofs.map((proof) => (
                  <li
                    key={proof.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{proof.fileName}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {proof.fileType} · {formatFileSize(proof.fileSize)}
                      </p>
                    </div>
                    {onViewProof && (
                      <button
                        type="button"
                        onClick={() => onViewProof(payment.id, proof)}
                        className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View proof</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>

          {canReview && (onVerify || onReject) && (
            <div className="flex items-center gap-2">
              {onReject && (
                <button
                  type="button"
                  onClick={() => onReject(payment)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reject</span>
                </button>
              )}
              {onVerify && (
                <button
                  type="button"
                  onClick={() => onVerify(payment)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Verify</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
