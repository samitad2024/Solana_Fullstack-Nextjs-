'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, KeyRound, Shield, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '@/domain/entities';
import {
  createSubAdminAction,
  deactivateSubAdminAction,
  deleteSubAdminAction,
  reactivateSubAdminAction,
  resetSubAdminPasswordAction,
} from '@/server/actions/user-actions';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

export function UserManagementView({
  superAdmin,
  subAdmins,
  maxSubAdmins,
}: {
  superAdmin: User;
  subAdmins: User[];
  maxSubAdmins: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({ fullName: '', username: '', email: '' });
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    username: string;
    password: string;
  } | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<User | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);

  const activeSubCount = subAdmins.filter((u) => u.isActive).length;
  const atLimit = activeSubCount >= maxSubAdmins;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createSubAdminAction(form);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setForm({ fullName: '', username: '', email: '' });
      setTempPasswordModal({
        username: res.data.user.username,
        password: res.data.temporaryPassword,
      });
      toast.success(`Sub-admin ${res.data.user.username} created.`);
      router.refresh();
    });
  }

  function handleDeactivateConfirm() {
    if (!deactivateTarget) return;
    const target = deactivateTarget;
    setDeactivateTarget(null);
    startTransition(async () => {
      const res = await deactivateSubAdminAction(target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${target.username} deactivated and signed out immediately.`);
      router.refresh();
    });
  }

  function handleReactivate(user: User) {
    startTransition(async () => {
      const res = await reactivateSubAdminAction(user.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${user.username} reactivated.`);
      router.refresh();
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    startTransition(async () => {
      const res = await deleteSubAdminAction(target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (res.data.mode === 'soft') {
        toast.success(
          `${target.username} has recorded transactions and was deactivated instead of deleted to preserve the financial audit trail.`,
        );
      } else {
        toast.success(`${target.username} permanently deleted.`);
      }
      router.refresh();
    });
  }

  function handleResetPassword(user: User) {
    startTransition(async () => {
      const res = await resetSubAdminPasswordAction(user.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setTempPasswordModal({
        username: user.username,
        password: res.data.temporaryPassword,
      });
      toast.success(`Password reset for ${user.username}; all sessions revoked.`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Users &amp; Access</h1>
        <p className="text-xs text-slate-500">
          {activeSubCount} of {maxSubAdmins} active sub-admin slots used
        </p>
      </div>

      <div className="card-minimal p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-slate-900" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-slate-900">{superAdmin.fullName}</p>
              <p className="font-mono text-xs text-slate-500">
                @{superAdmin.username} · {superAdmin.email}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white">
            SUPER ADMIN
          </span>
        </div>
      </div>

      <form onSubmit={handleCreate} className="card-minimal space-y-3 p-5">
        <h2 className="text-sm font-bold text-slate-900">Create Sub-Admin</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            required
            placeholder="Full Name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <input
            required
            placeholder="Username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={isPending || atLimit}
          title={atLimit ? `Sub-admin limit of ${maxSubAdmins} reached` : undefined}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{atLimit ? `Limit reached (${maxSubAdmins})` : 'Create Sub-Admin'}</span>
        </button>
      </form>

      <div className="card-minimal divide-y divide-slate-200">
        {subAdmins.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No sub-admins yet.</p>
        ) : (
          subAdmins.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {u.fullName}{' '}
                  <span className="font-mono text-slate-500">(@{u.username})</span>
                </p>
                <p className="text-slate-500">
                  {u.email} · {u.isActive ? 'Active' : 'Deactivated'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleResetPassword(u)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <KeyRound className="h-3 w-3" aria-hidden="true" />
                  <span>Reset Password</span>
                </button>
                {u.isActive ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setDeactivateTarget(u)}
                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100"
                  >
                    <UserX className="h-3 w-3" aria-hidden="true" />
                    <span>Deactivate</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleReactivate(u)}
                    className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <UserCheck className="h-3 w-3" aria-hidden="true" />
                    <span>Reactivate</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(u)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 font-semibold text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title={`Deactivate ${deactivateTarget?.username ?? ''}?`}
        description="They will be signed out immediately on their next request."
        confirmLabel="Deactivate"
        variant="destructive"
        isPending={isPending}
        onConfirm={handleDeactivateConfirm}
        onCancel={() => setDeactivateTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.username ?? ''}?`}
        description="If this sub-admin has authored students or payments, their account will be deactivated instead of deleted to preserve the financial audit trail."
        confirmLabel="Confirm Delete"
        variant="destructive"
        isPending={isPending}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

      {tempPasswordModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="card-minimal w-full max-w-md p-6 shadow-lg">
            <h2 className="text-base font-bold text-slate-900">
              Temporary Password for @{tempPasswordModal.username}
            </h2>
            <p className="mt-1 text-xs text-amber-800">
              Copy this password now. It will never be shown again.
            </p>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900">
              <span className="break-all">{tempPasswordModal.password}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(tempPasswordModal.password);
                  toast.success('Copied to clipboard.');
                }}
                aria-label="Copy temporary password"
                className="ml-2 rounded p-1 text-slate-600 hover:bg-slate-200"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setTempPasswordModal(null)}
              className="mt-5 w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

