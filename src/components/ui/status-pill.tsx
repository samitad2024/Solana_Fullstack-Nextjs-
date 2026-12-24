'use client';

import { CheckCircle2, Clock, XCircle, Award, Archive, UserCheck } from 'lucide-react';
import type { StudentStatus, VerificationStatus } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateStatus } from '@/lib/i18n/helpers';

type StatusValue = StudentStatus | VerificationStatus;

const STATUS_CONFIG: Record<
  StatusValue,
  { classes: string; Icon: typeof CheckCircle2 }
> = {
  PENDING: {
    classes: 'border-amber-200/80 bg-amber-50 text-amber-800',
    Icon: Clock,
  },
  VERIFIED: {
    classes: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
    Icon: CheckCircle2,
  },
  REJECTED: {
    classes: 'border-rose-200/80 bg-rose-50 text-rose-700',
    Icon: XCircle,
  },
  ACTIVE: {
    classes: 'border-blue-200/80 bg-blue-50 text-blue-700',
    Icon: UserCheck,
  },
  COC_READY: {
    classes: 'border-indigo-200/80 bg-indigo-50 text-[#5138ee]',
    Icon: Award,
  },
  CANCELLED: {
    classes: 'border-slate-200 bg-slate-100 text-slate-600',
    Icon: XCircle,
  },
  ARCHIVED: {
    classes: 'border-slate-200 bg-slate-100 text-slate-600',
    Icon: Archive,
  },
};

export function StatusPill({ status }: { status: StatusValue }) {
  const { dict } = useI18n();
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${cfg.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{translateStatus(dict, status)}</span>
    </span>
  );
}
