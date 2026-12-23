'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { registerStudentAction } from '@/server/actions/student-actions';

interface RegisterStudentDialogProps {
  open: boolean;
  provisionalCode: string;
  onClose: () => void;
}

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
  machineryCategory: 'Excavator',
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
  const router = useRouter();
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
        machineryCategory: form.machineryCategory,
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
        setError(res.error);
        return;
      }

      toast.success(
        `Trainee ${res.data.student.studentId} (${res.data.student.firstName} ${res.data.student.lastName}) registered.`,
      );
      handleClose();
      router.refresh();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-student-title"
    >
      <div className="card-minimal max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="register-student-title" className="text-base font-bold text-slate-900">
              Register New Trainee
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Provisional code:{' '}
              <span className="font-mono font-semibold text-slate-800">{provisionalCode}</span>{' '}
              (provisional) · Step {step} of 2
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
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
                <label className="block text-xs font-semibold text-slate-700">First Name *</label>
                <input
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Middle Name *</label>
                <input
                  required
                  value={form.middleName}
                  onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Last Name *</label>
                <input
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Gender *</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Phone *</label>
                <input
                  required
                  placeholder="0912345678"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Total Fee (ETB) *
                </label>
                <input
                  required
                  placeholder="45000"
                  value={form.totalFee}
                  onChange={(e) => setForm({ ...form, totalFee: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Category *</label>
                <select
                  value={form.machineryCategory}
                  onChange={(e) => setForm({ ...form, machineryCategory: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="Excavator">Excavator</option>
                  <option value="Bulldozer">Bulldozer</option>
                  <option value="Wheel Loader">Wheel Loader</option>
                  <option value="Crane">Crane</option>
                  <option value="Grader">Grader</option>
                  <option value="Forklift">Forklift</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">License Type</label>
                <input
                  placeholder="Optional (e.g. Level 3)"
                  value={form.licenseType}
                  onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Program</label>
                <input
                  placeholder="Optional (e.g. Heavy Machinery Operator)"
                  value={form.program}
                  onChange={(e) => setForm({ ...form, program: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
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
                <span>Record an initial payment now (lands in PENDING verification)</span>
              </label>

              {includeInitialPayment && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Amount (ETB) *
                    </label>
                    <input
                      required
                      value={form.paidAmount}
                      onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Method *</label>
                    <select
                      value={form.paymentMethod}
                      onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    >
                      <option value="CASH">Cash</option>
                      <option value="TELEBIRR">Telebirr</option>
                      <option value="CBE">CBE</option>
                      <option value="AWASH">Awash</option>
                      <option value="DASHEN">Dashen</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Payer Name *
                    </label>
                    <input
                      required
                      value={form.payerName}
                      onChange={(e) => setForm({ ...form, payerName: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Paid Account / Phone *
                    </label>
                    <input
                      required
                      value={form.paidAccount}
                      onChange={(e) => setForm({ ...form, paidAccount: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Transaction / Reference Number
                    </label>
                    <input
                      placeholder="Optional"
                      value={form.transactionNumber}
                      onChange={(e) => setForm({ ...form, transactionNumber: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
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
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Back
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              {step === 1 ? (
                <button
                  key="next-step"
                  type="button"
                  onClick={handleNextStep}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Next: Initial Payment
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
                  <span>Register Trainee</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
