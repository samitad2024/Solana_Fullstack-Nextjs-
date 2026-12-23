import { ChangePasswordForm } from '@/components/auth/change-password-form';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function AccountSettingsPage() {
  const session = await getSession();
  if (!session) return null;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="page-title">Account Settings</h1>
        <p className="page-subtitle">Manage your operator profile and password security</p>
      </div>

      <div className="card-elevated p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f6] pb-4">
          <h2 className="section-title">Operator Profile</h2>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[10.5px] font-bold tracking-[0.06em] ${
              session.user.role === 'SUPER_ADMIN'
                ? 'bg-[#0f1528] text-white'
                : 'border border-indigo-200 bg-indigo-50 text-indigo-800'
            }`}
          >
            {session.user.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : 'SUB ADMIN'}
          </span>
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-400">Full Name</dt>
            <dd className="mt-0.5 font-semibold text-[#0f1528]">{session.user.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-400">Username</dt>
            <dd className="mt-0.5 font-mono font-medium text-[#0f1528]">
              @{session.user.username}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium text-slate-400">Email Address</dt>
            <dd className="mt-0.5 font-medium text-[#0f1528]">{session.user.email}</dd>
          </div>
        </dl>
      </div>

      <div className="card-elevated p-5 sm:p-6">
        <h2 className="section-title mb-4">Change Password</h2>
        <ChangePasswordForm username={session.user.username} forced={false} />
      </div>
    </div>
  );
}
