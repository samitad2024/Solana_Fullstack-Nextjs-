import { ChangePasswordForm } from '@/components/auth/change-password-form';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function AccountSettingsPage() {
  const session = await getSession();
  if (!session) return null;

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div className="card-minimal p-5">
        <h1 className="text-lg font-bold text-slate-900">Account Settings</h1>
        <dl className="mt-4 grid grid-cols-2 gap-y-2 text-xs">
          <dt className="text-slate-500">Full Name</dt>
          <dd className="font-semibold text-slate-900">{session.user.fullName}</dd>
          <dt className="text-slate-500">Username</dt>
          <dd className="font-mono text-slate-900">@{session.user.username}</dd>
          <dt className="text-slate-500">Email</dt>
          <dd className="text-slate-900">{session.user.email}</dd>
          <dt className="text-slate-500">Role</dt>
          <dd className="font-mono font-semibold text-slate-900">{session.user.role}</dd>
        </dl>
      </div>

      <div className="card-minimal p-5">
        <h2 className="mb-4 text-sm font-bold text-slate-900">Change Password</h2>
        <ChangePasswordForm username={session.user.username} forced={false} />
      </div>
    </div>
  );
}

