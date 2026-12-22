'use client';

import { useActionState, useState } from 'react';
import { Check, Circle, KeyRound, Loader2 } from 'lucide-react';
import { changePasswordAction, type AuthActionState } from '@/server/actions/auth-actions';

interface ChangePasswordFormProps {
  username: string;
  forced: boolean;
}

const initialState: AuthActionState = {};

export function ChangePasswordForm({ username, forced }: ChangePasswordFormProps) {
  const [state, formAction, isPending] = useActionState(changePasswordAction, initialState);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  const hasMinLength = newPassword.length >= 12;
  const classesCount = [
    /[a-z]/.test(newPassword),
    /[A-Z]/.test(newPassword),
    /\d/.test(newPassword),
    /[^a-zA-Z0-9]/.test(newPassword),
  ].filter(Boolean).length;
  const hasThreeClasses = classesCount >= 3;
  const noCentreOrUser =
    newPassword.length > 0 &&
    !newPassword.toLowerCase().includes('solana') &&
    (username.length < 3 || !newPassword.toLowerCase().includes(username.toLowerCase()));
  const matchesConfirm = newPassword.length > 0 && newPassword === confirmPassword;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (newPassword !== confirmPassword) {
      e.preventDefault();
      setClientError('New password and confirmation do not match.');
      return;
    }
    setClientError(null);
  }

  const errorMessage = clientError ?? state.error;

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className="space-y-4">
      {forced && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
        >
          You must set a new password before accessing the dashboard.
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
        >
          {errorMessage}
        </div>
      )}

      <div>
        <label htmlFor="currentPassword" className="block text-xs font-semibold text-slate-700">
          Current Password
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        />
      </div>

      <div>
        <label htmlFor="newPassword" className="block text-xs font-semibold text-slate-700">
          New Password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        />
      </div>

      <div>
        <label htmlFor="confirmPassword" className="block text-xs font-semibold text-slate-700">
          Confirm New Password
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
        />
      </div>

      <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        {[
          { ok: hasMinLength, label: 'At least 12 characters' },
          { ok: hasThreeClasses, label: 'At least 3 of: uppercase, lowercase, digit, symbol' },
          { ok: noCentreOrUser, label: 'Does not contain your username or centre name' },
          { ok: matchesConfirm, label: 'Matches confirmation password' },
        ].map((rule) => (
          <li
            key={rule.label}
            className={`flex items-center gap-2 ${rule.ok ? 'text-emerald-700' : 'text-slate-500'}`}
          >
            {rule.ok ? (
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>

      <button
        type="submit"
        disabled={isPending}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60"
      >
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Updating password…</span>
          </>
        ) : (
          <>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Update Password</span>
          </>
        )}
      </button>
    </form>
  );
}

