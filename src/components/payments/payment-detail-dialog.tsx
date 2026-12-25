'use client';

import { useEffect, useRef } from 'react';
import { CheckCircle2, Image as ImageIcon, Pencil, Printer, X, XCircle } from 'lucide-react';
import type {
  Payment,
  PaymentCategory,
  PaymentMethod,
  PaymentProof,
  UserRole,
} from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatAddisDateTime } from '@/lib/format/date';
import { formatETB } from '@/lib/format/money';
import {
  translateMachinery,
  translatePaymentCategory,
  translatePaymentMethod,
} from '@/lib/i18n/helpers';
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
  onEdit?: (payment: Payment) => void;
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
  onEdit,
  onVerify,
  onReject,
  onClose,
}: PaymentDetailDialogProps) {
  const { dict, fmt } = useI18n();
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
  const canEdit =
    payment.verificationStatus === 'PENDING' &&
    Boolean(role === 'SUPER_ADMIN' || isSelfRecorded);

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-detail-title"
    >
      <div className="print-modal-card max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#e6eaf2] bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
        <div className="no-print mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="payment-detail-title" className="text-sm font-bold text-slate-900">
              {dict.payments.detailDialog.title}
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
              <span>{dict.common.print}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={dict.payments.detailDialog.closeAria}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div id="printable-payment-detail" className="space-y-4 text-xs">
          <div className="border-b border-slate-300 pb-3 text-center">
            <p className="text-sm font-bold text-slate-900">{dict.meta.orgFull}</p>
            <p className="text-[11px] text-slate-600">{dict.meta.locationFull}</p>
            <p className="mt-1 font-mono text-xs font-bold text-slate-900">
              {fmt(dict.payments.detailDialog.bannerTitle, { receipt: payment.receiptNumber })}
            </p>
          </div>

          {payment.verificationStatus === 'PENDING' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-center font-semibold text-amber-900">
              {dict.payments.detailDialog.pendingBanner}
            </div>
          )}

          {canReview && isSelfRecorded && (
            <div className="rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-amber-900">
              {dict.payments.detailDialog.selfVerifyBanner}
            </div>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-b border-slate-200 pb-4">
            <dt className="text-slate-500">{dict.payments.detailDialog.paymentCode}</dt>
            <dd className="text-right font-mono font-semibold text-slate-900">
              {payment.paymentId}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.receiptNumber}</dt>
            <dd className="text-right font-mono font-semibold text-slate-900">
              {payment.receiptNumber}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.status}</dt>
            <dd className="text-right">
              <StatusPill status={payment.verificationStatus} />
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.trainee}</dt>
            <dd className="text-right font-semibold text-slate-900">{traineeName}</dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.traineeCode}</dt>
            <dd className="text-right font-mono text-slate-800">{traineeCode}</dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.machineryCategory}</dt>
            <dd className="text-right text-slate-800">
              {machineryCategory === '—' ? '—' : translateMachinery(dict, machineryCategory)}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.paymentCategory}</dt>
            <dd className="text-right text-slate-800">
              {translatePaymentCategory(dict, payment.paymentCategory)}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.paymentMethod}</dt>
            <dd className="text-right font-medium text-slate-800">
              {translatePaymentMethod(dict, payment.paymentMethod)}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.txRef}</dt>
            <dd className="text-right font-mono text-slate-900">
              {payment.transactionNumber ?? '—'}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.payerName}</dt>
            <dd className="text-right font-medium text-slate-900">{payment.payerName}</dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.paidAccountRef}</dt>
            <dd className="text-right font-mono text-slate-900">{payment.paidAccount}</dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.paymentDate}</dt>
            <dd className="text-right font-mono text-slate-800">{payment.paymentDate}</dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.amountPaid}</dt>
            <dd className="text-right font-mono text-sm font-bold text-slate-900">
              {formatETB(payment.paidAmount)}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.recordedRemaining}</dt>
            <dd className="text-right font-mono font-semibold text-slate-800">
              {formatETB(payment.remainingBalance)}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.recordedBy}</dt>
            <dd className="text-right text-slate-800">
              {payment.recordedByName ?? dict.common.operator}
            </dd>

            <dt className="text-slate-500">{dict.payments.detailDialog.recordedAt}</dt>
            <dd className="text-right font-mono text-slate-700">
              {formatAddisDateTime(payment.createdAt)}
            </dd>

            {payment.verifiedAt && (
              <>
                <dt className="text-slate-500">{dict.payments.detailDialog.reviewedBy}</dt>
                <dd className="text-right text-slate-800">
                  {payment.verifiedByName ?? dict.payments.detailDialog.superAdminFallback} (
                  {formatAddisDateTime(payment.verifiedAt)})
                </dd>
              </>
            )}

            {payment.rejectionReason && (
              <>
                <dt className="text-slate-500">{dict.payments.detailDialog.rejectionReason}</dt>
                <dd className="text-right text-red-700">{payment.rejectionReason}</dd>
              </>
            )}
          </dl>

          {payment.proofs.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                {fmt(dict.payments.detailDialog.attachedProof, { count: payment.proofs.length })}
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
                        <span>{dict.payments.viewProof}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="no-print mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {dict.common.close}
            </button>
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(payment)}
                className="btn-secondary"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>{dict.payments.edit}</span>
              </button>
            )}
          </div>

          {canReview && (onVerify || onReject) && (
            <div className="flex items-center gap-2">
              {onReject && (
                <button
                  type="button"
                  onClick={() => onReject(payment)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{dict.payments.reject}</span>
                </button>
              )}
              {onVerify && (
                <button
                  type="button"
                  onClick={() => onVerify(payment)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{dict.payments.verify}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
