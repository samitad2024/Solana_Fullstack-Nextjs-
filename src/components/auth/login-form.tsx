'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { loginAction, type AuthActionState } from '@/server/actions/auth-actions';

interface LoginFormProps {
  nextPath: string;
  sessionEnded?: boolean;
}

const initialState: AuthActionState = {};

export function LoginForm({ nextPath, sessionEnded = false }: LoginFormProps) {
  const { dict } = useI18n();
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [username, setUsername] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.error && passwordRef.current) {
      passwordRef.current.value = '';
      passwordRef.current.focus();
    }
  }, [state]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    const errors: Record<string, string> = {};
    if (!username.trim()) {
      errors['username'] = 'Username is required.';
    }
    if (!passwordRef.current?.value) {
      errors['password'] = 'Password is required.';
    }
    if (Object.keys(errors).length > 0) {
      e.preventDefault();
      setClientErrors(errors);
      return;
    }
    setClientErrors({});
  }

  const rawUsernameError = clientErrors['username'] ?? state.fields?.['username'];
  const rawPasswordError = clientErrors['password'] ?? state.fields?.['password'];
  const usernameError = rawUsernameError ? translateErrorMessage(dict, rawUsernameError) : undefined;
  const passwordError = rawPasswordError ? translateErrorMessage(dict, rawPasswordError) : undefined;
  const isLocked = Boolean(state.lockedMinutes);

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className="space-y-4">
      <input type="hidden" name="next" value={nextPath} />

      {sessionEnded && !state.error && (
        <div
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"
        >
          {dict.auth.sessionEnded}
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
        >
          {translateErrorMessage(dict, state.error)}
        </div>
      )}

      <div>
        <label htmlFor="username" className="field-label">
          {dict.auth.username}
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          required
          disabled={isLocked}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          aria-invalid={Boolean(usernameError)}
          aria-describedby={usernameError ? 'username-error' : undefined}
          className="input-field mt-1.5 block h-10 w-full px-3 text-sm"
          placeholder={dict.auth.usernamePlaceholder}
        />
        {usernameError && (
          <p id="username-error" className="mt-1 text-xs text-red-600">
            {usernameError}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="password" className="field-label">
          {dict.auth.password}
        </label>
        <div className="relative mt-1.5">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            disabled={isLocked}
            defaultValue=""
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? 'password-error' : undefined}
            className="input-field block h-10 w-full py-2 pl-3 pr-10 text-sm"
            placeholder={dict.auth.passwordPlaceholder}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? dict.auth.hidePassword : dict.auth.showPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700 focus:outline-none"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {passwordError && (
          <p id="password-error" className="mt-1 text-xs text-red-600">
            {passwordError}
          </p>
        )}
      </div>

      <button type="submit" disabled={isPending || isLocked} className="btn-primary h-10 w-full text-sm">
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{dict.auth.signingIn}</span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span>{dict.auth.signIn}</span>
          </>
        )}
      </button>
    </form>
  );
}

