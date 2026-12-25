import { Suspense } from 'react';
import { io } from 'next/cache';
import { notFound } from 'next/navigation';
import { StudentDangerZone } from '@/components/students/student-danger-zone';
import { StudentEditForm } from '@/components/students/student-edit-form';
import { StudentHeader } from '@/components/students/student-header';
import { StudentLedgerSummary } from '@/components/students/student-ledger-summary';
import { StudentPaymentHistory } from '@/components/students/student-payment-history';
import { StudentDetailSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { todayInAddis } from '@/lib/format/date';
import { getSession } from '@/server/auth/get-session';

async function StudentDetailContent({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  await io();
  const [session, { studentId }] = await Promise.all([getSession(), params]);
  if (!session) return null;

  const container = createContainer();
  const student = await container.getStudents.getById(studentId);
  if (!student) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <StudentHeader student={student} role={session.user.role} />
      <StudentLedgerSummary student={student} />
      <StudentEditForm student={student} />
      <StudentPaymentHistory
        student={student}
        todayDate={todayInAddis()}
        role={session.user.role}
        currentUserId={session.user.id}
      />
      <StudentDangerZone student={student} role={session.user.role} />
    </div>
  );
}

export default function StudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  return (
    <Suspense fallback={<StudentDetailSkeleton />}>
      <StudentDetailContent params={params} />
    </Suspense>
  );
}
