'use client';

import { useActionState, useState } from 'react';
import { Check, Circle, KeyRound, Loader2 } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { changePasswordAction, type AuthActionState } from '@/server/actions/auth-actions';

interface ChangePasswordFormProps {
  username: string;
  forced: boolean;
}

const initialState: AuthActionState = {};

export function ChangePasswordForm({ forced }: ChangePasswordFormProps) {
  const { dict } = useI18n();
  const [state, formAction, isPending] = useActionState(changePasswordAction, initialState);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [clientError, setClientError] = useState<string | null>(null);

  const matchesConfirm = newPassword.length > 0 && newPassword === confirmPassword;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (newPassword !== confirmPassword) {
      e.preventDefault();
      setClientError('New password and confirmation do not match.');
      return;
    }
    setClientError(null);
  }

  const rawError = clientError ?? state.error;
  const errorMessage = rawError ? translateErrorMessage(dict, rawError) : null;

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className="space-y-4">
      {forced && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
        >
          {dict.auth.mustChangePasswordNotice}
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
        <label htmlFor="currentPassword" className="field-label">
          {dict.auth.currentPassword}
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="input-field mt-1.5 block h-10 w-full px-3 text-sm"
        />
      </div>

      <div>
        <label htmlFor="newPassword" className="field-label">
          {dict.auth.newPassword}
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="input-field mt-1.5 block h-10 w-full px-3 text-sm"
        />
      </div>

      <div>
        <label htmlFor="confirmPassword" className="field-label">
          {dict.auth.confirmNewPassword}
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="input-field mt-1.5 block h-10 w-full px-3 text-sm"
        />
      </div>

      <ul className="space-y-1.5 rounded-xl border border-[#e6eaf2] bg-[#f8f9fc] p-3 text-xs">
        {[{ ok: matchesConfirm, label: dict.auth.matchesConfirmation }].map((rule) => (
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

      <button type="submit" disabled={isPending} className="btn-primary h-10 w-full text-sm">
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{dict.auth.updatingPassword}</span>
          </>
        ) : (
          <>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{dict.auth.updatePassword}</span>
          </>
        )}
      </button>
    </form>
  );
}

