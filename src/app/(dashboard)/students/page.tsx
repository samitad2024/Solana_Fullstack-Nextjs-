import { io } from 'next/cache';
import { studentFiltersSchema } from '@/application/schemas';
import { StudentTable } from '@/components/students/student-table';
import { createContainer } from '@/infrastructure/container';
import { todayInAddis } from '@/lib/format/date';

export const instant = false;

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
  const [paged, provisionalCode] = await Promise.all([
    container.getStudents.execute({
      ...(parsed.q ? { search: parsed.q } : {}),
      ...(parsed.status ? { status: parsed.status } : {}),
      ...(parsed.category ? { category: parsed.category } : {}),
      ...(parsed.verificationStatus ? { verificationStatus: parsed.verificationStatus } : {}),
      ...(parsed.financialStatus ? { financialStatus: parsed.financialStatus } : {}),
      ...(parsed.sort ? { sort: parsed.sort } : {}),
      page: parsed.page,
      pageSize: parsed.pageSize,
    }),
    container.getStudents.getNextStudentCode(),
  ]);

  await io();

  return (
    <StudentTable
      students={paged.data}
      page={paged.page}
      pageSize={paged.pageSize}
      total={paged.total}
      totalPages={paged.totalPages}
      provisionalCode={provisionalCode}
      todayDate={todayInAddis()}
      openRegisterInitially={getStr('register') === '1'}
    />
  );
}
