'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { formatETB, Money } from '@/lib/format/money';
import { recordPaymentAction } from '@/server/actions/payment-actions';

interface RecordPaymentDialogProps {
  open: boolean;
  student: Student | null;
  todayDate: string;
  onClose: () => void;
}

export function RecordPaymentDialog({
  open,
  student,
  todayDate,
  onClose,
}: RecordPaymentDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('TELEBIRR');
  const [category, setCategory] = useState('SECOND_ROUND');
  const [payerName, setPayerName] = useState('');
  const [paidAccount, setPaidAccount] = useState('');
  const [txNumber, setTxNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayDate);
  const [proofFile, setProofFile] = useState<File | null>(null);

  if (!open || !student) return null;

  const cleanAmount = amount.replace(/,/g, '').trim();
  const validPositive = /^\d+(\.\d{1,2})?$/.test(cleanAmount) && Number(cleanAmount) > 0;
  const projectedRemaining = validPositive
    ? Money.max(Money.zero(), Money.sub(student.remainingBalance, cleanAmount))
    : student.remainingBalance;
  const isOverpay = validPositive && Money.gt(cleanAmount, student.remainingBalance);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!student) return;
    setError(null);

    const fd = new FormData();
    fd.set('studentId', student.id);
    fd.set('paymentCategory', category);
    fd.set('paidAmount', amount);
    fd.set('payerName', payerName);
    fd.set('paidAccount', paidAccount);
    fd.set('paymentMethod', method);
    fd.set('transactionNumber', txNumber);
    fd.set('paymentDate', paymentDate);
    if (proofFile) {
      fd.set('proof', proofFile);
    }

    startTransition(async () => {
      const res = await recordPaymentAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.data.proofWarning) {
        toast.warning(res.data.proofWarning);
      }
      toast.success(
        `Payment ${res.data.payment.paymentId} (${formatETB(res.data.payment.paidAmount)}) recorded as PENDING.`,
      );
      onClose();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
    >
      <div className="card-minimal max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 shadow-lg">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="record-payment-title" className="text-base font-bold text-slate-900">
              Record Payment
            </h2>
            <p className="text-xs text-slate-500">
              {getStudentFullName(student)} ·{' '}
              <span className="font-mono">{student.studentId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
          <div>
            <span className="text-slate-500">Current Remaining:</span>
            <p className="font-mono font-bold text-slate-900">
              {formatETB(student.remainingBalance)}
            </p>
          </div>
          <div>
            <span className="text-slate-500">Projected After Verification:</span>
            <p className="font-mono font-bold text-blue-700">{formatETB(projectedRemaining)}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {isOverpay && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Overpayment notice: amount exceeds current remaining balance.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Amount (ETB) *</label>
              <input
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="FIRST_ROUND">First Round</option>
                <option value="SECOND_ROUND">Second Round</option>
                <option value="EXAMINATION">Examination</option>
                <option value="ADDITIONAL">Additional</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Method *</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="TELEBIRR">Telebirr</option>
                <option value="CBE">CBE</option>
                <option value="AWASH">Awash</option>
                <option value="DASHEN">Dashen</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Payment Date *</label>
              <input
                type="date"
                max={todayDate}
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Payer Name *</label>
              <input
                required
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {method === 'TELEBIRR' ? 'Sending Phone *' : 'Paid Account / Reference *'}
              </label>
              <input
                required
                value={paidAccount}
                onChange={(e) => setPaidAccount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Transaction Number *
              </label>
              <input
                required
                value={txNumber}
                onChange={(e) => setTxNumber(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Payment Proof (JPEG, PNG, WebP, PDF · max 5 MB)
              </label>
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{proofFile ? `${proofFile.name} (${proofFile.size} bytes)` : 'Attach proof file'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>Record Payment</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

