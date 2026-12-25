'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { AlertTriangle, Eye, EyeOff, Loader2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import type { PermanentDeleteResult } from '@/application/use-cases/students/PermanentDeleteStudentsUseCase';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatETB, Money } from '@/lib/format/money';
import { translateErrorMessage, translateStatus } from '@/lib/i18n/helpers';
import { permanentDeleteStudentsAction } from '@/server/actions/student-actions';

interface PermanentDeleteDialogProps {
  targets: Student[];
  open: boolean;
  onClose: () => void;
  onSuccess: (result: PermanentDeleteResult) => void;
}

function getExpectedPhrase(targets: Student[]): string {
  if (targets.length === 1 && targets[0]) {
    return `DELETE ${targets[0].studentId}`;
  }
  return `DELETE ${targets.length} TRAINEES`;
}

function PermanentDeleteForm({
  targets,
  onClose,
  onSuccess,
}: {
  targets: Student[];
  onClose: () => void;
  onSuccess: (result: PermanentDeleteResult) => void;
}) {
  const { dict, fmt } = useI18n();
  const [isPending, startTransition] = useTransition();
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isPending) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPending, onClose]);

  const expectedPhrase = getExpectedPhrase(targets);
  const pendingTargets = targets.filter((s) => Money.gt(s.pendingPaidAmount, Money.zero()));
  const hasPending = pendingTargets.length > 0;
  const totalVerifiedPaid = targets.reduce(
    (sum, s) => Money.add(sum, s.verifiedPaidAmount),
    Money.zero(),
  );
  const totalOutstanding = targets.reduce(
    (sum, s) => Money.add(sum, s.remainingBalance),
    Money.zero(),
  );
  const phraseMatches = confirmation.trim() === expectedPhrase;
  const canSubmit = !hasPending && phraseMatches && password.length > 0 && !isPending;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);

    startTransition(async () => {
      const res = await permanentDeleteStudentsAction({
        studentIds: targets.map((s) => s.id),
        confirmation: confirmation.trim(),
        password,
      });
      if (!res.ok) {
        setError(translateErrorMessage(dict, res.error));
        setPassword('');
        passwordInputRef.current?.focus();
        return;
      }

      if (res.data.deletedCount === 1) {
        toast.success(
          fmt(dict.students.permanentDelete.deletedSingleToast, {
            code: res.data.studentCodes[0] ?? '',
            retained: res.data.retainedPaymentsCount,
          }),
        );
      } else {
        toast.success(
          fmt(dict.students.permanentDelete.deletedBulkToast, {
            count: res.data.deletedCount,
            retained: res.data.retainedPaymentsCount,
          }),
        );
      }
      onSuccess(res.data);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/65 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permanent-delete-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-200 bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.35)]">
        <div className="flex items-start justify-between gap-4 border-b border-rose-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="permanent-delete-title" className="text-base font-bold text-rose-900">
                {targets.length === 1
                  ? dict.students.permanentDelete.titleSingle
                  : fmt(dict.students.permanentDelete.titleBulk, { count: targets.length })}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-rose-700">
                {dict.students.permanentDelete.warningTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label={dict.common.closeDialog}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 leading-relaxed text-rose-900">
            {dict.students.permanentDelete.warningBody}
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#e6eaf2] bg-[#f8f9fc] p-3">
            <div>
              <p className="text-[10.5px] font-medium text-slate-500">
                {dict.students.permanentDelete.summaryTrainees}
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-[#0f1528] tabular-nums">
                {targets.length}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-medium text-slate-500">
                {dict.students.permanentDelete.summaryVerifiedKept}
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold text-emerald-700 tabular-nums">
                {formatETB(totalVerifiedPaid)}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-medium text-slate-500">
                {dict.students.permanentDelete.summaryOutstanding}
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold text-amber-700 tabular-nums">
                {formatETB(totalOutstanding)}
              </p>
            </div>
          </div>

          <ul className="max-h-32 space-y-1.5 overflow-y-auto rounded-xl border border-[#e6eaf2] bg-white p-3">
            {targets.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold text-[#0f1528]">
                  {getStudentFullName(s)}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-slate-500">
                  {s.studentId} · {translateStatus(dict, s.status)}
                </span>
              </li>
            ))}
          </ul>

          {hasPending && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950"
            >
              <p className="font-bold">{dict.students.permanentDelete.pendingBlockedTitle}</p>
              <p className="mt-1 text-[11.5px]">
                {fmt(dict.students.permanentDelete.pendingBlockedBody, {
                  codes: pendingTargets.map((s) => s.studentId).join(', '),
                })}
              </p>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="permanent-delete-confirmation" className="field-label">
              {fmt(dict.students.permanentDelete.confirmationLabel, { phrase: expectedPhrase })}
            </label>
            <input
              id="permanent-delete-confirmation"
              type="text"
              autoComplete="off"
              spellCheck={false}
              disabled={hasPending || isPending}
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder={expectedPhrase}
              className="input-field mt-1.5 h-10 w-full px-3 font-mono text-sm"
            />
          </div>

          <div>
            <label htmlFor="permanent-delete-password" className="field-label">
              {dict.students.permanentDelete.passwordLabel}
            </label>
            <div className="relative mt-1.5">
              <input
                ref={passwordInputRef}
                id="permanent-delete-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                disabled={hasPending || isPending}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={dict.students.permanentDelete.passwordPlaceholder}
                className="input-field h-10 w-full pl-3 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? dict.auth.hidePassword : dict.auth.showPassword}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-700"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button type="button" disabled={isPending} onClick={onClose} className="btn-secondary">
              {dict.common.cancel}
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{dict.students.permanentDelete.submit}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PermanentDeleteDialog({
  targets,
  open,
  onClose,
  onSuccess,
}: PermanentDeleteDialogProps) {
  if (!open || targets.length === 0) return null;
  const formKey = targets
    .map((t) => `${t.id}:${t.updatedAt}`)
    .sort()
    .join('|');
  return (
    <PermanentDeleteForm key={formKey} targets={targets} onClose={onClose} onSuccess={onSuccess} />
  );
}
