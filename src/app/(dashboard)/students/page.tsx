import { Suspense } from 'react';
import { io } from 'next/cache';
import { studentFiltersSchema } from '@/application/schemas';
import { StudentTable } from '@/components/students/student-table';
import { StudentsSkeleton } from '@/components/ui/skeletons';
import { createContainer } from '@/infrastructure/container';
import { todayInAddis } from '@/lib/format/date';
import { getSession } from '@/server/auth/get-session';

async function StudentsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await io();
  const sp = await searchParams;
  const getStr = (k: string) => (typeof sp[k] === 'string' ? sp[k] : undefined);

  const parsed = studentFiltersSchema.parse({
    ...(getStr('q') ? { q: getStr('q')! } : {}),
    ...(getStr('status') ? { status: getStr('status')! } : {}),
    ...(getStr('category') ? { category: getStr('category')! } : {}),
    ...(getStr('verificationStatus') ? { verificationStatus: getStr('verificationStatus')! } : {}),
    ...(getStr('financialStatus') ? { financialStatus: getStr('financialStatus')! } : {}),
    ...(getStr('sort') ? { sort: getStr('sort')! } : {}),
    ...(getStr('page') ? { page: getStr('page')! } : {}),
    ...(getStr('pageSize') ? { pageSize: getStr('pageSize')! } : {}),
  });

  const container = createContainer();
  const [session, paged, provisionalCode] = await Promise.all([
    getSession(),
    container.getStudents.execute(
      {
        ...(parsed.q ? { search: parsed.q } : {}),
        ...(parsed.status ? { status: parsed.status } : {}),
        ...(parsed.category ? { category: parsed.category } : {}),
        ...(parsed.verificationStatus ? { verificationStatus: parsed.verificationStatus } : {}),
        ...(parsed.financialStatus ? { financialStatus: parsed.financialStatus } : {}),
        ...(parsed.sort ? { sort: parsed.sort } : {}),
        page: parsed.page,
        pageSize: parsed.pageSize,
      },
      { includePayments: false },
    ),
    container.getStudents.getNextStudentCode(),
  ]);

  return (
    <StudentTable
      students={paged.data}
      page={paged.page}
      pageSize={paged.pageSize}
      total={paged.total}
      totalPages={paged.totalPages}
      provisionalCode={provisionalCode}
      todayDate={todayInAddis()}
      role={session?.user.role ?? 'SUB_ADMIN'}
      openRegisterInitially={getStr('register') === '1'}
    />
  );
}

export default function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<StudentsSkeleton />}>
      <StudentsContent searchParams={searchParams} />
    </Suspense>
  );
}
