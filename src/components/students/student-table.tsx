'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, UserPlus, Users, Wallet } from 'lucide-react';
import type { Student } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { formatETB, Money } from '@/lib/format/money';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusPill } from '@/components/ui/status-pill';
import { RecordPaymentDialog } from '@/components/payments/record-payment-dialog';
import { RegisterStudentDialog } from './register-student-dialog';

interface StudentTableProps {
  students: Student[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  provisionalCode: string;
  todayDate: string;
  openRegisterInitially?: boolean;
}

export function StudentTable({
  students,
  page,
  pageSize,
  total,
  totalPages,
  provisionalCode,
  todayDate,
  openRegisterInitially = false,
}: StudentTableProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [registerOpen, setRegisterOpen] = useState(openRegisterInitially);
  const [paymentStudent, setPaymentStudent] = useState<Student | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const currentQ = searchParams.get('q') ?? '';
      if (query.trim() === currentQ) return;
      const next = new URLSearchParams(searchParams.toString());
      if (query.trim()) {
        next.set('q', query.trim());
      } else {
        next.delete('q');
      }
      next.set('page', '1');
      startTransition(() => {
        router.replace(`/students?${next.toString()}`);
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query, router, searchParams]);

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value && value !== 'ALL') {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') next.set('page', '1');
    startTransition(() => {
      router.replace(`/students?${next.toString()}`);
    });
  }

  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(total, page * pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {searchParams.get('status') === 'COC_READY' ? 'COC Ready Roster' : 'Trainee Roster'}
          </h1>
          <p className="text-xs text-slate-500">
            Search by name, code, phone, transaction number, or receipt number
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRegisterOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Register trainee</span>
        </button>
      </div>

      <div className="card-minimal flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trainees, TX, or receipt…"
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={searchParams.get('status') ?? 'ALL'}
          onChange={(e) => updateParam('status', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="COC_READY">COC Ready</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select
          aria-label="Filter by financial status"
          value={searchParams.get('financialStatus') ?? 'ALL'}
          onChange={(e) => updateParam('financialStatus', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
        >
          <option value="ALL">All Balances</option>
          <option value="FULLY_PAID">Fully Paid</option>
          <option value="UNPAID">Unpaid</option>
        </select>
        <select
          aria-label="Filter by category"
          value={searchParams.get('category') ?? 'ALL'}
          onChange={(e) => updateParam('category', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
        >
          <option value="ALL">All Categories</option>
          <option value="Excavator">Excavator</option>
          <option value="Bulldozer">Bulldozer</option>
          <option value="Wheel Loader">Wheel Loader</option>
          <option value="Crane">Crane</option>
          <option value="Grader">Grader</option>
          <option value="Forklift">Forklift</option>
        </select>
        <select
          aria-label="Filter by payment verification"
          value={searchParams.get('verificationStatus') ?? 'ALL'}
          onChange={(e) => updateParam('verificationStatus', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
        >
          <option value="ALL">All Payment States</option>
          <option value="VERIFIED">Has Verified Payment</option>
          <option value="PENDING">Has Pending Payment</option>
        </select>
        <select
          aria-label="Sort trainees"
          value={searchParams.get('sort') ?? 'registeredAt.desc'}
          onChange={(e) => updateParam('sort', e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
        >
          <option value="registeredAt.desc">Newest Registered</option>
          <option value="registeredAt.asc">Oldest Registered</option>
          <option value="name.asc">Name (A–Z)</option>
          <option value="name.desc">Name (Z–A)</option>
          <option value="balance.desc">Highest Remaining</option>
          <option value="balance.asc">Lowest Remaining</option>
          <option value="status.asc">Status</option>
        </select>
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No trainees match these filters"
          description="Try clearing your search or filters, or register a new trainee."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                router.replace('/students');
              }}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="card-minimal overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Code</th>
                  <th scope="col" className="px-4 py-3">Trainee</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Total Fee</th>
                  <th scope="col" className="px-4 py-3 text-right">Verified Paid</th>
                  <th scope="col" className="px-4 py-3 text-right">Remaining</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                      <Link href={`/students/${s.id}`} className="hover:underline">
                        {s.studentId}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/students/${s.id}`} className="font-semibold text-slate-900 hover:underline">
                        {getStudentFullName(s)}
                      </Link>
                      <p className="font-mono text-[11px] text-slate-500">{s.phone}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.machineryCategory}</td>
                    <td className="px-4 py-3">
                      <StatusPill status={s.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono">{formatETB(s.totalFee)}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700">
                      {formatETB(s.verifiedPaidAmount)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold ${Money.isZero(s.remainingBalance) ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                    >
                      {formatETB(s.remainingBalance)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={s.status === 'CANCELLED' || s.status === 'ARCHIVED'}
                        title={
                          s.status === 'CANCELLED' || s.status === 'ARCHIVED'
                            ? `Payments disabled for ${s.status.toLowerCase()} trainees`
                            : undefined
                        }
                        onClick={() => setPaymentStudent(s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Wallet className="h-3 w-3" aria-hidden="true" />
                        <span>Pay</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-200 md:hidden">
            {students.map((s) => (
              <div key={s.id} className="space-y-2 p-4 text-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <Link href={`/students/${s.id}`} className="font-semibold text-slate-900">
                      {getStudentFullName(s)}
                    </Link>
                    <p className="font-mono text-[11px] text-slate-500">{s.studentId}</p>
                  </div>
                  <StatusPill status={s.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Remaining:</span>
                  <span className="font-mono font-semibold">{formatETB(s.remainingBalance)}</span>
                </div>
                <button
                  type="button"
                  disabled={s.status === 'CANCELLED' || s.status === 'ARCHIVED'}
                  onClick={() => setPaymentStudent(s)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Record payment
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span className="font-mono">
              {startIdx}–{endIdx} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      <RegisterStudentDialog
        open={registerOpen}
        provisionalCode={provisionalCode}
        onClose={() => setRegisterOpen(false)}
      />
      <RecordPaymentDialog
        open={Boolean(paymentStudent)}
        student={paymentStudent}
        todayDate={todayDate}
        onClose={() => setPaymentStudent(null)}
      />
    </div>
  );
}

