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
        <h1 className="page-title">Users &amp; Access</h1>
        <p className="page-subtitle">
          {activeSubCount} of {maxSubAdmins} active sub-admin slots used
        </p>
      </div>

      <div className="card-elevated p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0f1528] text-white shadow-sm">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0f1528]">{superAdmin.fullName}</p>
              <p className="font-mono text-xs text-slate-500">
                @{superAdmin.username} · {superAdmin.email}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#0f1528] px-3 py-1 text-[10.5px] font-bold tracking-[0.06em] text-white">
            SUPER ADMIN
          </span>
        </div>
      </div>

      <form onSubmit={handleCreate} className="card-elevated space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="section-title">Create Sub-Admin</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Sub-admins can register trainees, edit contact info, and record pending payments
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <input
            required
            placeholder="Full Name"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            className="input-field h-10 px-3 text-[13px]"
          />
          <input
            required
            placeholder="Username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="input-field h-10 px-3 text-[13px]"
          />
          <input
            required
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="input-field h-10 px-3 text-[13px]"
          />
        </div>
        <button
          type="submit"
          disabled={isPending || atLimit}
          title={atLimit ? `Sub-admin limit of ${maxSubAdmins} reached` : undefined}
          className="btn-primary h-10"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{atLimit ? `Limit reached (${maxSubAdmins})` : 'Create Sub-Admin'}</span>
        </button>
      </form>

      <div className="card-elevated overflow-hidden">
        <div className="border-b border-[#eef2f6] bg-[#f8f9fc] px-5 py-3 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          Sub-Admin Accounts ({subAdmins.length})
        </div>
        <div className="divide-y divide-[#eef2f6]">
          {subAdmins.length === 0 ? (
            <p className="p-8 text-center text-[13px] text-slate-500">No sub-admins yet.</p>
          ) : (
            subAdmins.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs transition-colors hover:bg-[#f6f7fc]"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13.5px] font-semibold text-[#0f1528]">{u.fullName}</p>
                    <span className="font-mono text-xs text-slate-400">@{u.username}</span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                        u.isActive
                          ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </div>
                  <p className="text-slate-500">{u.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleResetPassword(u)}
                    className="btn-secondary h-8 px-3 py-0"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>Reset Password</span>
                  </button>
                  {u.isActive ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setDeactivateTarget(u)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                    >
                      <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Deactivate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleReactivate(u)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reactivate</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setDeleteTarget(u)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#e6eaf2] bg-white px-3 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f1528]/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e6eaf2] bg-white p-6 shadow-[0_24px_48px_-12px_rgba(15,21,40,0.28)]">
            <h2 className="text-[15px] font-bold text-[#0f1528]">
              Temporary Password for @{tempPasswordModal.username}
            </h2>
            <p className="mt-1 text-xs font-medium text-amber-700">
              Copy this password now. It will never be shown again.
            </p>
            <div className="mt-3.5 flex items-center justify-between rounded-xl border border-[#e6eaf2] bg-[#f8f9fc] px-3.5 py-2.5 font-mono text-sm font-bold text-[#0f1528]">
              <span className="break-all">{tempPasswordModal.password}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(tempPasswordModal.password);
                  toast.success('Copied to clipboard.');
                }}
                aria-label="Copy temporary password"
                className="ml-2 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200 hover:text-[#0f1528]"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setTempPasswordModal(null)}
              className="btn-primary mt-5 h-10 w-full"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
