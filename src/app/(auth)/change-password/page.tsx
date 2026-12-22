import { KeyRound } from 'lucide-react';
import { redirect } from 'next/navigation';
import { ChangePasswordForm } from '@/components/auth/change-password-form';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function ChangePasswordPage() {
  const session = await getSession();
  if (!session) {
    redirect('/login?next=/change-password');
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="card-minimal w-full max-w-md p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Account Security · {session.user.username}
            </p>
            <h1 className="text-lg font-bold text-slate-900">Change Password</h1>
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

