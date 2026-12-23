'use client';

import { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { Payment } from '@/domain/entities';
import { formatETB } from '@/lib/format/money';
import { StatusPill } from '@/components/ui/status-pill';

export function ReceiptDialog({
  payment,
  onClose,
}: {
  payment: Payment | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!payment) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payment, onClose]);

  if (!payment) return null;

  const traineeName = payment.studentName ?? payment.studentSnapshot?.fullName ?? '—';
  const traineeCode = payment.studentCode ?? payment.studentSnapshot?.studentCode ?? '—';
  const category = payment.machineryCategory ?? payment.studentSnapshot?.machineryCategory ?? '—';

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-dialog-title"
    >
      <div className="print-modal-card max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6eaf2] bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
        <div className="no-print mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 id="receipt-dialog-title" className="text-sm font-bold text-slate-900">
            Payment Receipt
          </h2>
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
              aria-label="Close receipt"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div id="printable-receipt" className="space-y-4 text-xs">
          <div className="border-b border-slate-300 pb-3 text-center">
            <p className="text-sm font-bold text-slate-900">
              Solana Machinery Rentals &amp; License Center
            </p>
            <p className="text-[11px] text-slate-600">Bole Sub-City, Addis Ababa, Ethiopia</p>
            <p className="mt-1 font-mono text-xs font-bold text-slate-900">
              {payment.receiptNumber}
            </p>
          </div>

          {payment.verificationStatus === 'PENDING' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-center font-semibold text-amber-900">
              PENDING VERIFICATION — Not yet applied to authoritative balance
            </div>
          )}

          {payment.verificationStatus === 'REJECTED' && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-center font-semibold text-red-900">
              REJECTED — Not applied to authoritative balance
              {payment.rejectionReason ? `: ${payment.rejectionReason}` : ''}
            </div>
          )}

          <dl className="grid grid-cols-2 gap-y-2 gap-x-4">
            <dt className="text-slate-500">Payment Code</dt>
            <dd className="text-right font-mono font-semibold">{payment.paymentId}</dd>

            <dt className="text-slate-500">Date</dt>
            <dd className="text-right font-mono">{payment.paymentDate}</dd>

            <dt className="text-slate-500">Trainee</dt>
            <dd className="text-right font-semibold">{traineeName}</dd>

            <dt className="text-slate-500">Trainee Code</dt>
            <dd className="text-right font-mono">{traineeCode}</dd>

            <dt className="text-slate-500">Machinery Category</dt>
            <dd className="text-right">{category}</dd>

            <dt className="text-slate-500">Payment Method</dt>
            <dd className="text-right">{payment.paymentMethod}</dd>

            <dt className="text-slate-500">Transaction Ref</dt>
            <dd className="text-right font-mono">{payment.transactionNumber ?? '—'}</dd>

            <dt className="text-slate-500">Payer / Account</dt>
            <dd className="text-right">
              {payment.payerName} ({payment.paidAccount})
            </dd>

            <dt className="text-slate-500">Amount Paid</dt>
            <dd className="text-right font-mono text-sm font-bold text-slate-900">
              {formatETB(payment.paidAmount)}
            </dd>

            <dt className="text-slate-500">
              {payment.verificationStatus === 'PENDING'
                ? 'Projected Remaining Balance'
                : 'Remaining Balance'}
            </dt>
            <dd className="text-right font-mono font-semibold">
              {payment.verificationStatus === 'REJECTED'
                ? 'Not applied (Rejected)'
                : formatETB(payment.remainingBalance)}
            </dd>

            <dt className="text-slate-500">Status</dt>
            <dd className="text-right">
              <StatusPill status={payment.verificationStatus} />
            </dd>

            <dt className="text-slate-500">Recorded By</dt>
            <dd className="text-right">{payment.recordedByName ?? 'Operator'}</dd>

            {payment.verifiedAt && (
              <>
                <dt className="text-slate-500">
                  {payment.verificationStatus === 'REJECTED' ? 'Rejected By' : 'Verified By'}
                </dt>
                <dd className="text-right">
                  {payment.verifiedByName ?? 'Super Admin'} ({payment.verifiedAt.slice(0, 10)})
                </dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
}
