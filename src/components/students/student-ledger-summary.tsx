import { CheckCircle2, Clock, Scale, Wallet } from 'lucide-react';
import type { Student } from '@/domain/entities';
import { formatETB, Money } from '@/lib/format/money';

export function StudentLedgerSummary({ student }: { student: Student }) {
  const isCleared = Money.isZero(student.remainingBalance);

  const cards = [
    {
      label: 'Total Course Fee',
      value: formatETB(student.totalFee),
      valueClass: 'text-[#0f1528]',
      icon: Wallet,
      iconClass: 'bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80',
    },
    {
      label: 'Verified Paid',
      value: formatETB(student.verifiedPaidAmount),
      valueClass: 'text-emerald-600',
      icon: CheckCircle2,
      iconClass: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80',
    },
    {
      label: 'Pending (Unverified)',
      value: formatETB(student.pendingPaidAmount),
      valueClass: 'text-amber-600',
      icon: Clock,
      iconClass: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100/80',
    },
    {
      label: 'Remaining Balance',
      value: formatETB(student.remainingBalance),
      valueClass: isCleared ? 'text-emerald-600' : 'text-[#0f1528]',
      icon: Scale,
      iconClass: isCleared
        ? 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80'
        : 'bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80',
    },
  ];

  return (
    <div className="space-y-3">
      {student.isOverpaid && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Overpayment detected: verified payments exceed course fee by{' '}
          <span className="font-mono font-bold tabular-nums">
            {formatETB(student.overpaidAmount)}
          </span>
          .
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card-elevated machinery-border flex items-center gap-3.5 p-4">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconClass}`}
              >
                <Icon className="h-[19px] w-[19px]" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-slate-500">{card.label}</p>
                <p
                  className={`mt-0.5 truncate whitespace-nowrap font-mono text-lg font-bold tracking-tight tabular-nums ${card.valueClass}`}
                >
                  {card.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
