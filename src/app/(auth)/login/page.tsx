import { ShieldCheck } from 'lucide-react';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

interface LoginPageProps {
  searchParams: Promise<{ next?: string; reason?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await getSession();
  if (session) {
    redirect(session.user.mustChangePassword ? '/change-password' : '/');
  }

  const params = await searchParams;
  const nextPath = params.next && params.next.startsWith('/') ? params.next : '/';
  const sessionEnded = params.reason === 'session_ended';

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="card-minimal w-full max-w-md p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bole Sub-City · Addis Ababa
            </p>
            <h1 className="text-lg font-bold text-slate-900">
              Solana Machinery Rentals &amp; License Center
            </h1>
          </div>
        </div>

        <LoginForm nextPath={nextPath} sessionEnded={sessionEnded} />

        <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Authorized operators only. Contact the Super Administrator for account access.
        </p>
      </div>
    </main>
  );
}

