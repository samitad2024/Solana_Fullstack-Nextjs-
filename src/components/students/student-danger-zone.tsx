'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type { Student, UserRole } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { translateStatus } from '@/lib/i18n/helpers';
import { PermanentDeleteDialog } from './permanent-delete-dialog';

export function StudentDangerZone({ student, role }: { student: Student; role: UserRole }) {
  const { dict, fmt } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  if (role !== 'SUPER_ADMIN' || (student.status !== 'ARCHIVED' && student.status !== 'CANCELLED')) {
    return null;
  }

  return (
    <>
      <section className="rounded-2xl border border-rose-200 bg-rose-50/45 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-rose-900">{dict.students.dangerZone.title}</h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-rose-800">
                {fmt(dict.students.dangerZone.subtitle, {
                  status: translateStatus(dict, student.status),
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dict.students.dangerZone.button}</span>
          </button>
        </div>
      </section>

      <PermanentDeleteDialog
        targets={[student]}
        open={open}
        onClose={() => setOpen(false)}
        onSuccess={() => {
          setOpen(false);
          router.replace(`/students?status=${student.status}`);
        }}
      />
    </>
  );
}
