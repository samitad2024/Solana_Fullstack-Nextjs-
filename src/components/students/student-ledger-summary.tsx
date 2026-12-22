import type { Student } from '@/domain/entities';
import { formatETB } from '@/lib/format/money';

export function StudentLedgerSummary({ student }: { student: Student }) {
  return (
    <div className="space-y-3">
      {student.isOverpaid && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          Overpayment detected: verified payments exceed course fee by{' '}
          <span className="font-mono font-bold">{formatETB(student.overpaidAmount)}</span>.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Total Course Fee</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-slate-900">
            {formatETB(student.totalFee)}
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Verified Paid</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-emerald-700">
            {formatETB(student.verifiedPaidAmount)}
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Pending (Not Yet Applied)</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-amber-700">
            {formatETB(student.pendingPaidAmount)}
          </p>
        </div>
        <div className="card-minimal p-4">
          <p className="text-xs font-medium text-slate-500">Remaining Balance</p>
          <p className="mt-1 text-right font-mono text-lg font-bold text-slate-900">
            {formatETB(student.remainingBalance)}
          </p>
        </div>
      </div>
    </div>
  );
}

