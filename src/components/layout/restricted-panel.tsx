import Link from 'next/link';
import { Lock } from 'lucide-react';

export function RestrictedPanel({ capability }: { capability: string }) {
  return (
    <div className="mx-auto mt-12 max-w-md">
      <div className="card-minimal p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          Restricted — Super Administrator only
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This area requires the <span className="font-mono font-semibold">{capability}</span>{' '}
          capability, which is reserved for the Super Administrator.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

