'use client';

import { useState } from 'react';
import { FileText, Image as ImageIcon, Wallet } from 'lucide-react';
import type { Payment, PaymentProof, Student } from '@/domain/entities';
import { formatETB } from '@/lib/format/money';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/status-pill';
import { ProofPreviewDialog } from '@/components/payments/proof-preview-dialog';
import { ReceiptDialog } from '@/components/payments/receipt-dialog';
import { RecordPaymentDialog } from '@/components/payments/record-payment-dialog';

export function StudentPaymentHistory({
  student,
  todayDate,
}: {
  student: Student;
  todayDate: string;
}) {
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    paymentId: string;
    proof: PaymentProof;
  } | null>(null);
  const [recordOpen, setRecordOpen] = useState(false);

  const payments = student.payments ?? [];
  const canRecordPayment = student.status === 'ACTIVE' || student.status === 'COC_READY';

  return (
    <section className="card-minimal overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <h2 className="text-sm font-bold text-slate-900">Payment History</h2>
        <button
          type="button"
          disabled={!canRecordPayment}
          title={
            canRecordPayment
              ? undefined
              : `Payments cannot be recorded for ${student.status.toLowerCase()} trainees.`
          }
          onClick={() => setRecordOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Record payment</span>
        </button>
      </div>

      {payments.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={Wallet}
            title="No payments recorded yet"
            description="Record the first installment payment for this trainee."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Payment / Receipt
                </th>
                <th scope="col" className="px-4 py-3">
                  Date
                </th>
                <th scope="col" className="px-4 py-3">
                  Method / TX
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Amount
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-mono">
                    <p className="font-semibold text-slate-900">{p.paymentId}</p>
                    <p className="text-[11px] text-slate-500">{p.receiptNumber}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">{p.paymentDate}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{p.paymentMethod}</p>
                    {p.transactionNumber && (
                      <p className="font-mono text-[11px] text-slate-500">{p.transactionNumber}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                    {formatETB(p.paidAmount)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={p.verificationStatus} />
                    {p.rejectionReason && (
                      <p className="mt-1 text-[11px] text-red-700">{p.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReceiptPayment(p)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        <span>Receipt</span>
                      </button>
                      {p.proofs[0] && (
                        <button
                          type="button"
                          onClick={() => setPreviewTarget({ paymentId: p.id, proof: p.proofs[0]! })}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <ImageIcon className="h-3 w-3" aria-hidden="true" />
                          <span>Proof</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ReceiptDialog payment={receiptPayment} onClose={() => setReceiptPayment(null)} />
      <ProofPreviewDialog
        paymentId={previewTarget?.paymentId ?? ''}
        proof={previewTarget?.proof ?? null}
        onClose={() => setPreviewTarget(null)}
      />
      <RecordPaymentDialog
        open={recordOpen}
        student={student}
        todayDate={todayDate}
        onClose={() => setRecordOpen(false)}
      />
    </section>
  );
}
