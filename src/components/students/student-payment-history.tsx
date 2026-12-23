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
    <section className="card-elevated overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f6] px-5 py-4 sm:px-6">
        <div>
          <h2 className="section-title">Payment History</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {payments.length} recorded installment transaction(s)
          </p>
        </div>
        <button
          type="button"
          disabled={!canRecordPayment}
          title={
            canRecordPayment
              ? undefined
              : `Payments cannot be recorded for ${student.status.toLowerCase()} trainees.`
          }
          onClick={() => setRecordOpen(true)}
          className="btn-primary h-9 px-3.5 text-xs"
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
          <table className="w-full text-left text-[12.5px]">
            <thead className="table-head">
              <tr>
                <th scope="col" className="px-5 py-3.5">
                  Payment / Receipt
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Date
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Method / TX
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  Amount
                </th>
                <th scope="col" className="px-5 py-3.5">
                  Status
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2f6]">
              {payments.map((p) => (
                <tr key={p.id} className="table-row">
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs">
                    <p className="font-semibold text-[#0f1528]">{p.paymentId}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{p.receiptNumber}</p>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-slate-600">
                    {p.paymentDate}
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-[#0f1528]">{p.paymentMethod}</p>
                    {p.transactionNumber && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {p.transactionNumber}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold text-[#0f1528] tabular-nums">
                    {formatETB(p.paidAmount)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={p.verificationStatus} />
                    {p.rejectionReason && (
                      <p className="mt-1 text-[11px] text-rose-600">{p.rejectionReason}</p>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReceiptPayment(p)}
                        className="btn-secondary h-8 px-2.5 py-0 text-[11.5px]"
                      >
                        <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Receipt</span>
                      </button>
                      {p.proofs[0] && (
                        <button
                          type="button"
                          onClick={() => setPreviewTarget({ paymentId: p.id, proof: p.proofs[0]! })}
                          className="btn-secondary h-8 px-2.5 py-0 text-[11.5px]"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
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
