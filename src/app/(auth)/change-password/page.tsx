import { Suspense } from 'react';
import { KeyRound } from 'lucide-react';
import { redirect } from 'next/navigation';
import { ChangePasswordForm } from '@/components/auth/change-password-form';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { formatMessage } from '@/lib/i18n/helpers';
import { getDictionary } from '@/lib/i18n/server';
import { getSession } from '@/server/auth/get-session';

async function ChangePasswordContent() {
  const [session, { dict }] = await Promise.all([getSession(), getDictionary()]);
  if (!session) {
    redirect('/login?next=/change-password');
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-[#f4f6fb] bg-[radial-gradient(ellipse_at_top,rgba(81,56,238,0.08),transparent_55%)] px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LanguageSwitcher />
      </div>

      <div className="card-elevated w-full max-w-md p-8">
        <div className="mb-7 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0f1528] text-white shadow-sm">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5138ee]">
              {formatMessage(dict.auth.accountSecurity, { username: session.user.username })}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-[#0f1528]">
              {dict.auth.changePasswordTitle}
            </h1>
          </div>
        </div>

        <ChangePasswordForm
          username={session.user.username}
          forced={session.user.mustChangePassword}
        />
      </div>
    </main>
  );
}

export default function ChangePasswordPage() {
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
      <ChangePasswordContent />
    </Suspense>
  );
}
