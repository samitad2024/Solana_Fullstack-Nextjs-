import { Suspense } from 'react';
import { ShieldCheck } from 'lucide-react';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { getDictionary } from '@/lib/i18n/server';
import { getSession } from '@/server/auth/get-session';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; reason?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const [session, { dict }, params] = await Promise.all([
    getSession(),
    getDictionary(),
    searchParams,
  ]);
  if (session) {
    redirect(session.user.mustChangePassword ? '/change-password' : '/');
  }

  const nextPath = params.next && params.next.startsWith('/') ? params.next : '/';
  const sessionEnded = params.reason === 'session_ended';

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#f4f6fb] bg-[radial-gradient(ellipse_at_top,rgba(81,56,238,0.08),transparent_55%)] px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LanguageSwitcher />
      </div>

      <div className="card-elevated w-full max-w-md p-8">
        <div className="mb-7 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0f1528] text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5138ee]">
              {dict.auth.loginLocation}
            </p>
            <h1 className="text-[17px] font-bold leading-snug tracking-tight text-[#0f1528]">
              {dict.meta.orgFull}
            </h1>
          </div>
        </div>

        <LoginForm nextPath={nextPath} sessionEnded={sessionEnded} />

        <p className="mt-6 border-t border-[#eef2f6] pt-4 text-center text-xs text-slate-500">
          {dict.auth.loginFooter}
        </p>
      </div>
    </main>
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f4f6fb]">
          <div
            aria-label="Loading"
            className="h-7 w-7 animate-spin rounded-full border-2 border-[#e6eaf2] border-t-[#5138ee]"
          />
        </main>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
