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
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6fb] bg-[radial-gradient(ellipse_at_top,rgba(81,56,238,0.08),transparent_55%)] px-4 py-12">
      <div className="card-elevated w-full max-w-md p-8">
        <div className="mb-7 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0f1528] text-white shadow-sm">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5138ee]">
              Account Security · {session.user.username}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-[#0f1528]">Change Password</h1>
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
