'use client';

import { CheckCircle2, Clock, Scale, Wallet } from 'lucide-react';
import type { Student } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatETB, Money } from '@/lib/format/money';

export function StudentLedgerSummary({ student }: { student: Student }) {
  const { dict } = useI18n();
  const isCleared = Money.isZero(student.remainingBalance);

  const cards = [
    {
      label: dict.students.ledger.totalCourseFee,
      value: formatETB(student.totalFee),
      valueClass: 'text-[#0f1528]',
      icon: Wallet,
      iconClass: 'bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80',
    },
    {
      label: dict.students.ledger.verifiedPaid,
      value: formatETB(student.verifiedPaidAmount),
      valueClass: 'text-emerald-600',
      icon: CheckCircle2,
      iconClass: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100/80',
    },
    {
      label: dict.students.ledger.pendingUnverified,
      value: formatETB(student.pendingPaidAmount),
      valueClass: 'text-amber-600',
      icon: Clock,
      iconClass: 'bg-amber-50 text-amber-600 ring-1 ring-amber-100/80',
    },
    {
      label: dict.students.ledger.remainingBalance,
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
          {dict.students.ledger.overpaymentDetectedPrefix}
          <span className="font-mono font-bold tabular-nums">
            {formatETB(student.overpaidAmount)}
          </span>
          {dict.students.ledger.overpaymentDetectedSuffix}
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
