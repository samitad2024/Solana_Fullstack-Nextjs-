import type { LucideIcon } from 'lucide-react';

export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accentClass = 'text-slate-600',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  accentClass?: string;
}) {
  return (
    <div className="card-minimal machinery-border p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <Icon className={`h-4 w-4 shrink-0 ${accentClass}`} aria-hidden="true" />
      </div>
      <p className="mt-2 text-right font-mono text-xl font-bold text-slate-900">{value}</p>
      {subtext && <p className="mt-1 text-right font-mono text-xs text-slate-500">{subtext}</p>}
    </div>
  );
}

