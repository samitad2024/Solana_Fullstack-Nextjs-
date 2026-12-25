'use client';

import { useRef, useState, useTransition } from 'react';
import { Loader2, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { registerStudentAction } from '@/server/actions/student-actions';

interface RegisterStudentDialogProps {
  open: boolean;
  provisionalCode: string;
  onClose: () => void;
}

const OTHER_CATEGORY_VALUE = '__OTHER__';

const INITIAL_FORM = {
  firstName: '',
  middleName: '',
  lastName: '',
  gender: 'Male',
  phone: '',
  alternativePhone: '',
  emergencyContact: '',
  emergencyPhone: '',
  program: '',
  machineryCategory: '',
  customCategory: '',
  licenseType: '',
  totalFee: '',
  paidAmount: '',
  payerName: '',
  paidAccount: '',
  paymentMethod: 'TELEBIRR',
  transactionNumber: '',
};

export function RegisterStudentDialog({
  open,
  provisionalCode,
  onClose,
}: RegisterStudentDialogProps) {
  const { dict, fmt } = useI18n();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [step, setStep] = useState<1 | 2>(1);
  const [includeInitialPayment, setIncludeInitialPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState(INITIAL_FORM);

  if (!open) return null;

  function handleClose() {
    setStep(1);
    setIncludeInitialPayment(false);
    setError(null);
    setForm(INITIAL_FORM);
    onClose();
  }

  function handleNextStep() {
    if (formRef.current && !formRef.current.reportValidity()) {
      return;
    }
    setError(null);
    setStep(2);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }
    setError(null);

    startTransition(async () => {
      const resolvedCategory =
        form.machineryCategory === OTHER_CATEGORY_VALUE
          ? form.customCategory.trim()
          : form.machineryCategory;

      const payload = {
        firstName: form.firstName,
        middleName: form.middleName,
        lastName: form.lastName,
        gender: form.gender,
        phone: form.phone,
        alternativePhone: form.alternativePhone || null,
        emergencyContact: form.emergencyContact || null,
        emergencyPhone: form.emergencyPhone || null,
        program: form.program,
        machineryCategory: resolvedCategory,
        licenseType: form.licenseType,
        totalFee: form.totalFee,
        ...(includeInitialPayment
          ? {
              initialPayment: {
                paidAmount: form.paidAmount,
                payerName: form.payerName,
                paidAccount: form.paidAccount,
                paymentMethod: form.paymentMethod,
                transactionNumber: form.transactionNumber.trim() || null,
              },
            }
          : {}),
      };

      const res = await registerStudentAction(payload);
      if (!res.ok) {
        setError(translateErrorMessage(dict, res.error));
        return;
      }

      toast.success(
        fmt(dict.students.registerDialog.registeredToast, {
          code: res.data.student.studentId,
          firstName: res.data.student.firstName,
          lastName: res.data.student.lastName,
        }),
      );
      handleClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-student-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#e6eaf2] bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="register-student-title" className="text-base font-bold text-slate-900">
              {dict.students.registerDialog.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {dict.students.registerDialog.provisionalCode}{' '}
              <span className="font-mono font-semibold text-slate-800">{provisionalCode}</span>{' '}
              {fmt(dict.students.registerDialog.provisionalSuffix, { step })}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={dict.common.closeDialog}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          {step === 1 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.firstName}
                </label>
                <input
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.middleName}
                </label>
                <input
                  required
                  value={form.middleName}
                  onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.lastName}
                </label>
                <input
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.gender}
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                >
                  <option value="Male">{dict.enums.gender.Male}</option>
                  <option value="Female">{dict.enums.gender.Female}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.phone}
                </label>
                <input
                  required
                  placeholder="0912345678"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.totalFee}
                </label>
                <input
                  required
                  placeholder="45000"
                  value={form.totalFee}
                  onChange={(e) => setForm({ ...form, totalFee: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.category}
                </label>
                <select
                  value={form.machineryCategory}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      machineryCategory: e.target.value,
                      ...(e.target.value !== OTHER_CATEGORY_VALUE ? { customCategory: '' } : {}),
                    })
                  }
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                >
                  <option value="">{dict.students.registerDialog.categoryPlaceholder}</option>
                  <option value="Excavator">{dict.enums.machinery.Excavator}</option>
                  <option value="Bulldozer">{dict.enums.machinery.Bulldozer}</option>
                  <option value="Wheel Loader">{dict.enums.machinery['Wheel Loader']}</option>
                  <option value="Crane">{dict.enums.machinery.Crane}</option>
                  <option value="Grader">{dict.enums.machinery.Grader}</option>
                  <option value="Forklift">{dict.enums.machinery.Forklift}</option>
                  <option value={OTHER_CATEGORY_VALUE}>
                    {dict.students.registerDialog.categoryOther}
                  </option>
                </select>
                {form.machineryCategory === OTHER_CATEGORY_VALUE && (
                  <input
                    required
                    maxLength={100}
                    aria-label={dict.students.registerDialog.customCategory}
                    placeholder={dict.students.registerDialog.customCategoryPlaceholder}
                    value={form.customCategory}
                    onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                    className="input-field mt-2 w-full px-3 py-2 text-sm"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.licenseType}
                </label>
                <input
                  placeholder={dict.students.registerDialog.licensePlaceholder}
                  value={form.licenseType}
                  onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {dict.students.registerDialog.program}
                </label>
                <input
                  placeholder={dict.students.registerDialog.programPlaceholder}
                  value={form.program}
                  onChange={(e) => setForm({ ...form, program: e.target.value })}
                  className="input-field mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={includeInitialPayment}
                  onChange={(e) => setIncludeInitialPayment(e.target.checked)}
                />
                <span>{dict.students.registerDialog.includeInitialPayment}</span>
              </label>

              {includeInitialPayment && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {dict.students.registerDialog.amount}
                    </label>
                    <input
                      required
                      value={form.paidAmount}
                      onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                      className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {dict.students.registerDialog.method}
                    </label>
                    <select
                      value={form.paymentMethod}
                      onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                      className="input-field mt-1 w-full px-3 py-2 text-sm"
                    >
                      <option value="CASH">{dict.enums.paymentMethod.CASH}</option>
                      <option value="TELEBIRR">{dict.enums.paymentMethod.TELEBIRR}</option>
                      <option value="CBE">{dict.enums.paymentMethod.CBE}</option>
                      <option value="AWASH">{dict.enums.paymentMethod.AWASH}</option>
                      <option value="DASHEN">{dict.enums.paymentMethod.DASHEN}</option>
                      <option value="BANK_TRANSFER">{dict.enums.paymentMethod.BANK_TRANSFER}</option>
                      <option value="OTHER">{dict.enums.paymentMethod.OTHER}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {dict.students.registerDialog.payerName}
                    </label>
                    <input
                      required
                      value={form.payerName}
                      onChange={(e) => setForm({ ...form, payerName: e.target.value })}
                      className="input-field mt-1 w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      {dict.students.registerDialog.paidAccount}
                    </label>
                    <input
                      required
                      value={form.paidAccount}
                      onChange={(e) => setForm({ ...form, paidAccount: e.target.value })}
                      className="input-field mt-1 w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {dict.students.registerDialog.txNumber}
                    </label>
                    <input
                      placeholder={dict.common.optional}
                      value={form.transactionNumber}
                      onChange={(e) => setForm({ ...form, transactionNumber: e.target.value })}
                      className="input-field mt-1 w-full px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            {step === 2 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep(1);
                }}
                className="btn-secondary"
              >
                {dict.common.back}
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleClose} className="btn-secondary">
                {dict.common.cancel}
              </button>
              {step === 1 ? (
                <button
                  key="next-step"
                  type="button"
                  onClick={handleNextStep}
                  className="btn-primary text-xs"
                >
                  {dict.students.registerDialog.nextInitialPayment}
                </button>
              ) : (
                <button
                  key="submit-register"
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{dict.students.registerDialog.submit}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
