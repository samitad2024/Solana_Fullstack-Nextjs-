'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import {
  archiveStudentsSchema,
  permanentDeleteStudentsSchema,
  purgeStudentsSchema,
  registerStudentSchema,
  updateStudentDetailsSchema,
  updateStudentStatusSchema,
} from '@/application/schemas';
import type { PermanentDeleteResult } from '@/application/use-cases/students/PermanentDeleteStudentsUseCase';
import type { RegisterStudentResult } from '@/application/use-cases/students/RegisterStudentUseCase';
import type { Student } from '@/domain/entities';
import { createContainer } from '@/infrastructure/container';
import { toActionError, type ActionResult } from '@/lib/http/action-result';
import { requireCapability } from '@/server/auth/require-capability';
import { verifySuperAdminReAuth } from '@/server/auth/verify-reauth';

async function getActionMeta() {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for');
  return {
    ipAddress: forwarded?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '127.0.0.1',
    userAgent: hdrs.get('user-agent')?.slice(0, 255) ?? null,
    requestId: hdrs.get('x-request-id') ?? null,
  };
}

export async function registerStudentAction(
  input: unknown,
): Promise<ActionResult<RegisterStudentResult>> {
  try {
    const session = await requireCapability('REGISTER_STUDENT');
    const parsed = registerStudentSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const result = await container.registerStudent.execute(parsed, session.user, meta);

    revalidatePath('/');
    revalidatePath('/students');
    revalidatePath('/verification');
    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateStudentDetailsAction(
  studentId: string,
  input: unknown,
): Promise<ActionResult<Student>> {
  try {
    const session = await requireCapability('EDIT_STUDENT_INFO');
    const parsed = updateStudentDetailsSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const student = await container.updateStudentDetails.execute(
      studentId,
      {
        ...(parsed.firstName !== undefined ? { firstName: parsed.firstName } : {}),
        ...(parsed.middleName !== undefined ? { middleName: parsed.middleName } : {}),
        ...(parsed.lastName !== undefined ? { lastName: parsed.lastName } : {}),
        ...(parsed.gender !== undefined ? { gender: parsed.gender } : {}),
        ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
        ...(parsed.alternativePhone !== undefined
          ? { alternativePhone: parsed.alternativePhone }
          : {}),
        ...(parsed.emergencyContact !== undefined
          ? { emergencyContact: parsed.emergencyContact }
          : {}),
        ...(parsed.emergencyPhone !== undefined ? { emergencyPhone: parsed.emergencyPhone } : {}),
        ...(parsed.program !== undefined ? { program: parsed.program } : {}),
        ...(parsed.machineryCategory !== undefined
          ? { machineryCategory: parsed.machineryCategory }
          : {}),
        ...(parsed.licenseType !== undefined ? { licenseType: parsed.licenseType } : {}),
      },
      session.user,
      meta,
    );

    revalidatePath('/students');
    revalidatePath(`/students/${student.id}`);
    revalidatePath(`/students/${student.studentId}`);
    revalidatePath('/verification');
    revalidatePath('/reports/coc-roster');
    revalidatePath('/reports/financial');
    return { ok: true, data: student };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateStudentStatusAction(
  studentId: string,
  input: unknown,
): Promise<ActionResult<Student>> {
  try {
    const session = await requireCapability(
      'MOVE_STUDENT_TO_COC',
      'Access Denied: Only Super Admin can change student lifecycle status.',
    );
    const parsed = updateStudentStatusSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const student = await container.updateStudentStatus.execute(
      studentId,
      parsed.status,
      session.user,
      {
        ...(parsed.acknowledgeOutstandingBalance !== undefined
          ? { acknowledgeOutstandingBalance: parsed.acknowledgeOutstandingBalance }
          : {}),
      },
      meta,
    );

    revalidatePath('/');
    revalidatePath('/students');
    revalidatePath(`/students/${student.id}`);
    revalidatePath('/reports/coc-roster');
    return { ok: true, data: student };
  } catch (err) {
    return toActionError(err);
  }
}

export async function purgeStudentsAction(
  input: unknown,
): Promise<ActionResult<{ count: number }>> {
  try {
    const session = await requireCapability(
      'DELETE_CLEARED_COC_STUDENT',
      'Access Denied: Only Super Admin can purge completed COC student records.',
    );
    const parsed = purgeStudentsSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const count = await container.purgeCompletedCOCStudents.execute(
      parsed.studentIds,
      session.user,
      meta,
    );

    revalidatePath('/');
    revalidatePath('/students');
    revalidatePath('/reports/coc-roster');
    revalidatePath('/reports/financial');
    revalidatePath('/audit');
    return { ok: true, data: { count } };
  } catch (err) {
    return toActionError(err);
  }
}

export async function permanentDeleteStudentsAction(
  input: unknown,
): Promise<ActionResult<PermanentDeleteResult>> {
  try {
    const session = await requireCapability(
      'DELETE_CLEARED_COC_STUDENT',
      'Access Denied: Only Super Admin can permanently delete trainee records.',
    );
    const parsed = permanentDeleteStudentsSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();

    await verifySuperAdminReAuth(
      container,
      session.user,
      parsed.password,
      meta,
      parsed.studentIds,
    );

    const result = await container.permanentDeleteStudents.execute(
      parsed.studentIds,
      parsed.confirmation,
      session.user,
      meta,
    );

    revalidatePath('/');
    revalidatePath('/students');
    for (const id of parsed.studentIds) {
      revalidatePath(`/students/${id}`);
    }
    revalidatePath('/reports/coc-roster');
    revalidatePath('/reports/financial');
    revalidatePath('/audit');
    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

export async function archiveStudentsAction(
  input: unknown,
): Promise<ActionResult<{ count: number }>> {
  try {
    const session = await requireCapability(
      'MOVE_STUDENT_TO_COC',
      'Access Denied: Only Super Admin can archive completed COC student records.',
    );
    const parsed = archiveStudentsSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const count = await container.archiveCompletedCOCStudents.execute(
      parsed.studentIds,
      session.user,
      {
        ...(parsed.note ? { note: parsed.note } : {}),
        ...(parsed.acknowledgeOutstandingBalance !== undefined
          ? { acknowledgeOutstandingBalance: parsed.acknowledgeOutstandingBalance }
          : {}),
      },
      meta,
    );

    revalidatePath('/');
    revalidatePath('/students');
    revalidatePath('/reports/coc-roster');
    revalidatePath('/reports/financial');
    revalidatePath('/audit');
    return { ok: true, data: { count } };
  } catch (err) {
    return toActionError(err);
  }
}
