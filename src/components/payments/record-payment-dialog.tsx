'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatETB, Money } from '@/lib/format/money';
import { translateErrorMessage } from '@/lib/i18n/helpers';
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
  const { dict, fmt } = useI18n();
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
    if (txNumber.trim()) {
      fd.set('transactionNumber', txNumber.trim());
    }
    fd.set('paymentDate', paymentDate);

    startTransition(async () => {
      const res = await recordPaymentAction(fd);
      if (!res.ok) {
        setError(translateErrorMessage(dict, res.error));
        return;
      }
      if (res.data.proofWarning) {
        toast.warning(res.data.proofWarning);
      }
      toast.success(
        fmt(dict.payments.recordDialog.recordedToast, {
          paymentId: res.data.payment.paymentId,
          amount: formatETB(res.data.payment.paidAmount),
        }),
      );
      onClose();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-payment-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6eaf2] bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="record-payment-title" className="text-base font-bold text-slate-900">
              {dict.payments.recordDialog.title}
            </h2>
            <p className="text-xs text-slate-500">
              {getStudentFullName(student)} · <span className="font-mono">{student.studentId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.common.closeDialog}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
          <div>
            <span className="text-slate-500">{dict.payments.recordDialog.currentRemaining}</span>
            <p className="font-mono font-bold text-slate-900">
              {formatETB(student.remainingBalance)}
            </p>
          </div>
          <div>
            <span className="text-slate-500">{dict.payments.recordDialog.projectedAfter}</span>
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
              {dict.payments.recordDialog.overpaymentNotice}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.amount}
              </label>
              <input
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.category}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 text-sm"
              >
                <option value="FIRST_ROUND">{dict.enums.paymentCategory.FIRST_ROUND}</option>
                <option value="SECOND_ROUND">{dict.enums.paymentCategory.SECOND_ROUND}</option>
                <option value="EXAMINATION">{dict.enums.paymentCategory.EXAMINATION}</option>
                <option value="ADDITIONAL">{dict.enums.paymentCategory.ADDITIONAL}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.method}
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 text-sm"
              >
                <option value="CASH">{dict.enums.paymentMethod.CASH}</option>
                <option value="TELEBIRR">{dict.enums.paymentMethod.TELEBIRR}</option>
                <option value="CBE">{dict.enums.paymentMethod.CBE}</option>
                <option value="AWASH">{dict.enums.paymentMethod.AWASH}</option>
                <option value="DASHEN">{dict.enums.paymentMethod.DASHEN}</option>
                <option value="BANK_TRANSFER">{dict.enums.paymentMethod.BANK_TRANSFER}</option>
                <option value="OTHER">{dict.enums.paymentMethod.OTHER}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.paymentDate}
              </label>
              <input
                type="date"
                max={todayDate}
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.payerName}
              </label>
              <input
                required
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {method === 'TELEBIRR'
                  ? dict.payments.recordDialog.sendingPhone
                  : dict.payments.recordDialog.paidAccount}
              </label>
              <input
                required
                value={paidAccount}
                onChange={(e) => setPaidAccount(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                {dict.payments.recordDialog.txNumber}
              </label>
              <input
                placeholder={dict.common.optional}
                value={txNumber}
                onChange={(e) => setTxNumber(e.target.value)}
                className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" onClick={onClose} className="btn-secondary">
              {dict.common.cancel}
            </button>
            <button type="submit" disabled={isPending} className="btn-primary text-xs">
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{dict.payments.recordDialog.submit}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
