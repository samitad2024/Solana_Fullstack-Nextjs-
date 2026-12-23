'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, Search, UserPlus, Users, Wallet } from 'lucide-react';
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

function FilterSelect({
  ariaLabel,
  value,
  onChange,
  children,
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field h-9 appearance-none pl-3 pr-8 text-xs font-semibold"
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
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
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">
            {searchParams.get('status') === 'COC_READY' ? 'COC Ready Roster' : 'Trainee Roster'}
          </h1>
          <p className="page-subtitle">
            Search by name, code, phone, transaction number, or receipt number
          </p>
        </div>
        <button
          type="button"
          onClick={() => setRegisterOpen(true)}
          className="btn-primary h-10 self-start sm:self-auto"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>Register trainee</span>
        </button>
      </div>

      <div className="card-elevated flex flex-wrap items-center gap-2.5 p-3.5">
        <div className="relative min-w-[230px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trainees, TX, or receipt…"
            className="input-field h-9 w-full pl-9 pr-3 text-[13px]"
          />
        </div>
        <FilterSelect
          ariaLabel="Filter by status"
          value={searchParams.get('status') ?? 'ALL'}
          onChange={(v) => updateParam('status', v)}
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="COC_READY">COC Ready</option>
          <option value="CANCELLED">Cancelled</option>
          <option value="ARCHIVED">Archived</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel="Filter by financial status"
          value={searchParams.get('financialStatus') ?? 'ALL'}
          onChange={(v) => updateParam('financialStatus', v)}
        >
          <option value="ALL">All Balances</option>
          <option value="FULLY_PAID">Fully Paid</option>
          <option value="UNPAID">Unpaid</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel="Filter by category"
          value={searchParams.get('category') ?? 'ALL'}
          onChange={(v) => updateParam('category', v)}
        >
          <option value="ALL">All Categories</option>
          <option value="Excavator">Excavator</option>
          <option value="Bulldozer">Bulldozer</option>
          <option value="Wheel Loader">Wheel Loader</option>
          <option value="Crane">Crane</option>
          <option value="Grader">Grader</option>
          <option value="Forklift">Forklift</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel="Filter by payment verification"
          value={searchParams.get('verificationStatus') ?? 'ALL'}
          onChange={(v) => updateParam('verificationStatus', v)}
        >
          <option value="ALL">All Payment States</option>
          <option value="VERIFIED">Has Verified Payment</option>
          <option value="PENDING">Has Pending Payment</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel="Sort trainees"
          value={searchParams.get('sort') ?? 'registeredAt.desc'}
          onChange={(v) => updateParam('sort', v)}
        >
          <option value="registeredAt.desc">Newest Registered</option>
          <option value="registeredAt.asc">Oldest Registered</option>
          <option value="name.asc">Name (A–Z)</option>
          <option value="name.desc">Name (Z–A)</option>
          <option value="balance.desc">Highest Remaining</option>
          <option value="balance.asc">Lowest Remaining</option>
          <option value="status.asc">Status</option>
        </FilterSelect>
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
              className="btn-secondary"
            >
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="card-elevated overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-[12.5px]">
              <thead className="table-head">
                <tr>
                  <th scope="col" className="px-5 py-3.5">
                    Code
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Trainee
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Category
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Total Fee
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Verified Paid
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Remaining
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f6]">
                {students.map((s) => (
                  <tr key={s.id} className="table-row">
                    <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-semibold text-[#0f1528]">
                      <Link
                        href={`/students/${s.id}`}
                        className="transition hover:text-[#5138ee] hover:underline"
                      >
                        {s.studentId}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/students/${s.id}`}
                        className="font-semibold text-[#0f1528] transition hover:text-[#5138ee] hover:underline"
                      >
                        {getStudentFullName(s)}
                      </Link>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">{s.phone}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{s.machineryCategory}</td>
                    <td className="px-5 py-3.5">
                      <StatusPill status={s.status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {formatETB(s.totalFee)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-medium text-emerald-600 tabular-nums">
                      {formatETB(s.verifiedPaidAmount)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        Money.isZero(s.remainingBalance) ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      {formatETB(s.remainingBalance)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={s.status === 'CANCELLED' || s.status === 'ARCHIVED'}
                        title={
                          s.status === 'CANCELLED' || s.status === 'ARCHIVED'
                            ? `Payments disabled for ${s.status.toLowerCase()} trainees`
                            : undefined
                        }
                        onClick={() => setPaymentStudent(s)}
                        className="btn-secondary h-8 px-3 py-0 text-[11.5px]"
                      >
                        <Wallet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Pay</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-[#eef2f6] md:hidden">
            {students.map((s) => (
              <div key={s.id} className="space-y-3 p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/students/${s.id}`}
                      className="text-sm font-semibold text-[#0f1528] hover:text-[#5138ee]"
                    >
                      {getStudentFullName(s)}
                    </Link>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {s.studentId} · {s.machineryCategory}
                    </p>
                  </div>
                  <StatusPill status={s.status} />
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f8f9fc] px-3 py-2 text-[11.5px]">
                  <div>
                    <span className="text-slate-400">Verified</span>
                    <p className="font-mono font-semibold text-emerald-600 tabular-nums">
                      {formatETB(s.verifiedPaidAmount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400">Remaining</span>
                    <p
                      className={`font-mono font-semibold tabular-nums ${
                        Money.isZero(s.remainingBalance) ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      {formatETB(s.remainingBalance)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={s.status === 'CANCELLED' || s.status === 'ARCHIVED'}
                  onClick={() => setPaymentStudent(s)}
                  className="btn-secondary min-h-[42px] w-full"
                >
                  <Wallet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Record payment</span>
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-[#e6eaf2] bg-[#fafbfd] px-5 py-3 text-xs text-slate-500">
            <span className="font-mono font-medium tabular-nums">
              {startIdx}–{endIdx} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="btn-secondary h-8 px-3 py-0"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                className="btn-secondary h-8 px-3 py-0"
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
