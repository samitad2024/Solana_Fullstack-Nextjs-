import { io } from 'next/cache';
import { notFound } from 'next/navigation';
import { StudentEditForm } from '@/components/students/student-edit-form';
import { StudentHeader } from '@/components/students/student-header';
import { StudentLedgerSummary } from '@/components/students/student-ledger-summary';
import { StudentPaymentHistory } from '@/components/students/student-payment-history';
import { createContainer } from '@/infrastructure/container';
import { todayInAddis } from '@/lib/format/date';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const session = await getSession();
  if (!session) return null;

  const { studentId } = await params;
  const container = createContainer();
  const student = await container.getStudents.getById(studentId);
  if (!student) {
    notFound();
  }

  await io();

  return (
    <div className="space-y-6">
      <StudentHeader student={student} role={session.user.role} />
      <StudentLedgerSummary student={student} />
      <StudentEditForm student={student} />
      <StudentPaymentHistory student={student} todayDate={todayInAddis()} />
    </div>
  );
}
