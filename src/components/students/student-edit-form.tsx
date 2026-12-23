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
    <form onSubmit={handleSubmit} className="card-minimal space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">Contact &amp; Program Details</h2>
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Save changes</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Primary Phone *</label>
          <input
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Alternative Phone</label>
          <input
            value={form.alternativePhone}
            onChange={(e) => setForm({ ...form, alternativePhone: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Emergency Contact</label>
          <input
            value={form.emergencyContact}
            onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Emergency Phone</label>
          <input
            value={form.emergencyPhone}
            onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Machinery Category</label>
          <input
            value={form.machineryCategory}
            onChange={(e) => setForm({ ...form, machineryCategory: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">License Type</label>
          <input
            value={form.licenseType}
            onChange={(e) => setForm({ ...form, licenseType: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Program</label>
          <input
            value={form.program}
            onChange={(e) => setForm({ ...form, program: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>
    </form>
  );
}

