'use client';

import { useState, useTransition } from 'react';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import type { Student } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateErrorMessage } from '@/lib/i18n/helpers';
import { updateStudentDetailsAction } from '@/server/actions/student-actions';

export function StudentEditForm({ student }: { student: Student }) {
  const { dict } = useI18n();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: student.firstName,
    middleName: student.middleName,
    lastName: student.lastName,
    gender: student.gender,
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
      });
      if (!res.ok) {
        setError(translateErrorMessage(dict, res.error));
        return;
      }
      toast.success(dict.students.editForm.updatedToast);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card-elevated space-y-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f6] pb-3.5">
        <div>
          <h2 className="section-title">{dict.students.editForm.title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{dict.students.editForm.subtitle}</p>
        </div>
        <button type="submit" disabled={isPending} className="btn-primary h-9 px-3.5 text-xs">
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{dict.students.editForm.saveChanges}</span>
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
          <label className="field-label">{dict.students.editForm.firstName}</label>
          <input
            required
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.middleName}</label>
          <input
            required
            value={form.middleName}
            onChange={(e) => setForm({ ...form, middleName: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.lastName}</label>
          <input
            required
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.gender}</label>
          <select
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          >
            <option value="Male">{dict.enums.gender.Male}</option>
            <option value="Female">{dict.enums.gender.Female}</option>
          </select>
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.primaryPhone}</label>
          <input
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.altPhone}</label>
          <input
            value={form.alternativePhone}
            onChange={(e) => setForm({ ...form, alternativePhone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.emergencyContact}</label>
          <input
            value={form.emergencyContact}
            onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.emergencyPhone}</label>
          <input
            value={form.emergencyPhone}
            onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 font-mono text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.machineryCategory}</label>
          <input
            value={form.machineryCategory}
            onChange={(e) => setForm({ ...form, machineryCategory: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.licenseType}</label>
          <input
            value={form.licenseType}
            onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
            className="input-field mt-1.5 h-9 w-full px-3 text-[13px]"
          />
        </div>
        <div>
          <label className="field-label">{dict.students.editForm.program}</label>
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
