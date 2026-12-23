import Link from 'next/link';
import { Lock } from 'lucide-react';

export function RestrictedPanel({ capability }: { capability: string }) {
  return (
    <div className="mx-auto mt-12 max-w-md">
      <div className="card-elevated p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold tracking-tight text-[#0f1528]">
          Restricted — Super Administrator only
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-600">
          This area requires the{' '}
          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#0f1528]">
            {capability}
          </span>{' '}
          capability, which is reserved for the Super Administrator.
        </p>
        <Link href="/" className="btn-primary mt-6">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
