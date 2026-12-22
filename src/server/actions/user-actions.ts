'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { createSubAdminSchema } from '@/application/schemas';
import type { CreateSubAdminResult } from '@/application/use-cases/users/ManageSubAdminUseCase';
import type { User } from '@/domain/entities';
import { createContainer } from '@/infrastructure/container';
import { toActionError, type ActionResult } from '@/lib/http/action-result';
import { requireCapability } from '@/server/auth/require-capability';

async function getActionMeta() {
  const hdrs = await headers();
  const forwarded = hdrs.get('x-forwarded-for');
  return {
    ipAddress: forwarded?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '127.0.0.1',
    userAgent: hdrs.get('user-agent')?.slice(0, 255) ?? null,
    requestId: hdrs.get('x-request-id') ?? null,
  };
}

export async function createSubAdminAction(
  input: unknown,
): Promise<ActionResult<CreateSubAdminResult>> {
  try {
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    const parsed = createSubAdminSchema.parse(input);
    const meta = await getActionMeta();
    const container = createContainer();
    const result = await container.manageSubAdmin.create(parsed, session.user, meta);
    revalidatePath('/settings/users');
    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deactivateSubAdminAction(userId: string): Promise<ActionResult<User>> {
  try {
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    const meta = await getActionMeta();
    const container = createContainer();
    const user = await container.manageSubAdmin.deactivate(userId, session.user, meta);
    revalidatePath('/settings/users');
    return { ok: true, data: user };
  } catch (err) {
    return toActionError(err);
  }
}

export async function reactivateSubAdminAction(userId: string): Promise<ActionResult<User>> {
  try {
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    const meta = await getActionMeta();
    const container = createContainer();
    const user = await container.manageSubAdmin.reactivate(userId, session.user, meta);
    revalidatePath('/settings/users');
    return { ok: true, data: user };
  } catch (err) {
    return toActionError(err);
  }
}

export async function resetSubAdminPasswordAction(
  userId: string,
): Promise<ActionResult<CreateSubAdminResult>> {
  try {
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    const meta = await getActionMeta();
    const container = createContainer();
    const result = await container.manageSubAdmin.resetPassword(userId, session.user, meta);
    revalidatePath('/settings/users');
    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteSubAdminAction(
  userId: string,
): Promise<ActionResult<{ mode: 'hard' | 'soft' }>> {
  try {
    const session = await requireCapability('MANAGE_SUB_ADMINS');
    const meta = await getActionMeta();
    const container = createContainer();
    const result = await container.manageSubAdmin.remove(userId, session.user, meta);
    revalidatePath('/settings/users');
    return { ok: true, data: result };
  } catch (err) {
    return toActionError(err);
  }
}

