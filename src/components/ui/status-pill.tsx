import { CheckCircle2, Clock, XCircle, Award, Archive, UserCheck } from 'lucide-react';
import type { StudentStatus, VerificationStatus } from '@/domain/entities';

type StatusValue = StudentStatus | VerificationStatus;

const STATUS_CONFIG: Record<
  StatusValue,
  { label: string; classes: string; Icon: typeof CheckCircle2 }
> = {
  PENDING: {
    label: 'Pending',
    classes: 'border-amber-200 bg-amber-50 text-amber-800',
    Icon: Clock,
  },
  VERIFIED: {
    label: 'Verified',
    classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'border-red-200 bg-red-50 text-red-800',
    Icon: XCircle,
  },
  ACTIVE: {
    label: 'Active',
    classes: 'border-blue-200 bg-blue-50 text-blue-800',
    Icon: UserCheck,
  },
  COC_READY: {
    label: 'COC Ready',
    classes: 'border-violet-200 bg-violet-50 text-violet-800',
    Icon: Award,
  },
  CANCELLED: {
    label: 'Cancelled',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
    Icon: XCircle,
  },
  ARCHIVED: {
    label: 'Archived',
    classes: 'border-slate-200 bg-slate-100 text-slate-700',
    Icon: Archive,
  },
};

export function StatusPill({ status }: { status: StatusValue }) {
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

