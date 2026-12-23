import Link from 'next/link';
import { FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb] px-4">
      <div className="card-elevated w-full max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-[#5138ee] ring-1 ring-indigo-100/80">
          <FileQuestion className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold tracking-tight text-[#0f1528]">Page not found</h1>
        <p className="mt-2 text-[13px] text-slate-500">
          The requested record or page could not be found.
        </p>
        <Link href="/" className="btn-primary mt-6">
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
