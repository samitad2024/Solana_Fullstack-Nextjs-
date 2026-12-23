'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { updateStudentDetailsAction } from '@/server/actions/student-actions';

export function StudentEditForm({ student }: { student: Student }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    phone: student.phone,
    alternativePhone: student.alternativePhone ?? '',
    emergencyContact: student.emergencyContact ?? '',
    emergencyPhone: student.emergencyPhone ?? '',
    program: student.program,
    machineryCategory: student.machineryCategory,
    licenseType: student.licenseType,
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await updateStudentDetailsAction(student.id, {
        phone: form.phone,
        alternativePhone: form.alternativePhone || null,
        emergencyContact: form.emergencyContact || null,
        emergencyPhone: form.emergencyPhone || null,
        program: form.program,
        machineryCategory: form.machineryCategory,
        licenseType: form.licenseType,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success('Trainee contact and program details updated.');
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card-elevated space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f6] pb-3.5">
        <div>
          <h2 className="section-title">Contact &amp; Program Details</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Keep trainee phone numbers and training assignment current
          </p>
        </div>
        <button type="submit" disabled={isPending} className="btn-primary h-9 px-3.5 text-xs">
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Save changes</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="field-label">Primary Phone *</label>
          <input
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">Alternative Phone</label>
          <input
            value={form.alternativePhone}
            onChange={(e) => setForm({ ...form, alternativePhone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">Emergency Contact</label>
          <input
            value={form.emergencyContact}
            onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">Emergency Phone</label>
          <input
            value={form.emergencyPhone}
            onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">Machinery Category</label>
          <input
            value={form.machineryCategory}
            onChange={(e) => setForm({ ...form, machineryCategory: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">License Type</label>
          <input
            value={form.licenseType}
            onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">Program</label>
          <input
            value={form.program}
            onChange={(e) => setForm({ ...form, program: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
      </div>
    </form>
  );
}
