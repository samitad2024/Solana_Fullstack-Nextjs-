'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, Loader2, Search, Trash2, UserPlus, Users, Wallet, XCircle } from 'lucide-react';
import type { Student, UserRole } from '@/domain/entities';
import { getStudentFullName } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { formatAddisDate, formatAddisDateTime } from '@/lib/format/date';
import { formatETB, Money } from '@/lib/format/money';
import { translateMachinery, translateStatus } from '@/lib/i18n/helpers';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkPendingSpinner } from '@/components/ui/link-pending-indicator';
import { StatusPill } from '@/components/ui/status-pill';
import { RecordPaymentDialog } from '@/components/payments/record-payment-dialog';
import { PermanentDeleteDialog } from './permanent-delete-dialog';
import { RegisterStudentDialog } from './register-student-dialog';

interface StudentTableProps {
  students: Student[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  provisionalCode: string;
  todayDate: string;
  role: UserRole;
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
  role,
  openRegisterInitially = false,
}: StudentTableProps) {
  const { dict, fmt } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [registerOpen, setRegisterOpen] = useState(openRegisterInitially);
  const [paymentStudent, setPaymentStudent] = useState<Student | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const statusFilter = searchParams.get('status') ?? '';
  const canBulkDelete =
    role === 'SUPER_ADMIN' && (statusFilter === 'ARCHIVED' || statusFilter === 'CANCELLED');
  const deletableStudents = canBulkDelete
    ? students.filter((s) => s.status === 'ARCHIVED' || s.status === 'CANCELLED')
    : [];
  const deletableIds = new Set(deletableStudents.map((s) => s.id));
  const activeSelectedIds = selectedIds.filter((id) => deletableIds.has(id));
  const selectedStudents = deletableStudents.filter((s) => activeSelectedIds.includes(s.id));

  function toggleAllDeletable(checked: boolean) {
    setSelectedIds(checked ? deletableStudents.map((s) => s.id) : []);
  }

  function toggleOneDeletable(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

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
    const shouldKeep = key === 'status' ? value !== '' : Boolean(value && value !== 'ALL');
    if (shouldKeep) {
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
            {searchParams.get('status') === 'COC_READY'
              ? dict.students.cocRosterTitle
              : dict.students.rosterTitle}
          </h1>
          <p className="page-subtitle">{dict.students.rosterSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {canBulkDelete && activeSelectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {fmt(dict.students.permanentDeleteSelected, { count: activeSelectedIds.length })}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="btn-primary h-10"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{dict.students.registerTrainee}</span>
          </button>
        </div>
      </div>

      <div className="card-elevated flex flex-wrap items-center gap-2.5 p-3.5">
        <div className="relative min-w-[230px] flex-1">
          {isPending ? (
            <Loader2
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#5138ee]"
              aria-hidden="true"
            />
          ) : (
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
          )}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.students.searchPlaceholder}
            className="input-field h-9 w-full pl-9 pr-3 text-[13px]"
          />
        </div>
        <FilterSelect
          ariaLabel={dict.students.filters.statusAria}
          value={searchParams.get('status') ?? ''}
          onChange={(v) => updateParam('status', v)}
        >
          <option value="">{dict.students.filters.allExcludingArchived}</option>
          <option value="ACTIVE">{dict.enums.status.ACTIVE}</option>
          <option value="COC_READY">{dict.enums.status.COC_READY}</option>
          <option value="CANCELLED">{dict.enums.status.CANCELLED}</option>
          <option value="ARCHIVED">{dict.enums.status.ARCHIVED}</option>
          <option value="ALL">{dict.students.filters.allStatuses}</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel={dict.students.filters.financialAria}
          value={searchParams.get('financialStatus') ?? 'ALL'}
          onChange={(v) => updateParam('financialStatus', v)}
        >
          <option value="ALL">{dict.students.filters.allBalances}</option>
          <option value="FULLY_PAID">{dict.students.filters.fullyPaid}</option>
          <option value="UNPAID">{dict.students.filters.unpaid}</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel={dict.students.filters.categoryAria}
          value={searchParams.get('category') ?? 'ALL'}
          onChange={(v) => updateParam('category', v)}
        >
          <option value="ALL">{dict.students.filters.allCategories}</option>
          <option value="Excavator">{dict.enums.machinery.Excavator}</option>
          <option value="Bulldozer">{dict.enums.machinery.Bulldozer}</option>
          <option value="Wheel Loader">{dict.enums.machinery['Wheel Loader']}</option>
          <option value="Crane">{dict.enums.machinery.Crane}</option>
          <option value="Grader">{dict.enums.machinery.Grader}</option>
          <option value="Forklift">{dict.enums.machinery.Forklift}</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel={dict.students.filters.verificationAria}
          value={searchParams.get('verificationStatus') ?? 'ALL'}
          onChange={(v) => updateParam('verificationStatus', v)}
        >
          <option value="ALL">{dict.students.filters.allPaymentStates}</option>
          <option value="VERIFIED">{dict.students.filters.hasVerified}</option>
          <option value="PENDING">{dict.students.filters.hasPending}</option>
        </FilterSelect>
        <FilterSelect
          ariaLabel={dict.students.filters.sortAria}
          value={searchParams.get('sort') ?? 'registeredAt.desc'}
          onChange={(v) => updateParam('sort', v)}
        >
          <option value="registeredAt.desc">{dict.students.filters.newestRegistered}</option>
          <option value="registeredAt.asc">{dict.students.filters.oldestRegistered}</option>
          <option value="name.asc">{dict.students.filters.nameAsc}</option>
          <option value="name.desc">{dict.students.filters.nameDesc}</option>
          <option value="balance.desc">{dict.students.filters.balanceDesc}</option>
          <option value="balance.asc">{dict.students.filters.balanceAsc}</option>
          <option value="status.asc">{dict.students.filters.statusSort}</option>
        </FilterSelect>
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title={dict.students.emptyTitle}
          description={dict.students.emptyDescription}
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                startTransition(() => {
                  router.replace('/students');
                });
              }}
              className="btn-secondary"
            >
              {dict.students.clearFilters}
            </button>
          }
        />
      ) : (
        <div
          className={`card-elevated overflow-hidden transition-opacity ${
            isPending ? 'opacity-65' : 'opacity-100'
          }`}
          aria-busy={isPending}
        >
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-[12.5px]">
              <thead className="table-head">
                <tr>
                  {canBulkDelete && (
                    <th scope="col" className="w-11 px-4 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={dict.students.selectAllOnPageAria}
                        checked={
                          deletableStudents.length > 0 &&
                          activeSelectedIds.length === deletableStudents.length
                        }
                        onChange={(e) => toggleAllDeletable(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 accent-rose-600"
                      />
                    </th>
                  )}
                  <th scope="col" className="px-4 py-3.5">
                    {dict.students.columns.code}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {dict.students.columns.trainee}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {dict.students.columns.category}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {dict.students.columns.registered}
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    {dict.students.columns.status}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    {dict.students.columns.totalFee}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    {dict.students.columns.verifiedPaid}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    {dict.students.columns.remaining}
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    {dict.students.columns.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f6]">
                {students.map((s) => {
                  const rejectedCount = s.rejectedPaymentCount ?? 0;
                  const hasRejected = rejectedCount > 0;
                  return (
                  <tr
                    key={s.id}
                    className={
                      hasRejected
                        ? 'bg-rose-50/40 transition-colors hover:bg-rose-50/75 shadow-[inset_3px_0_0_#e11d48]'
                        : 'table-row'
                    }
                  >
                    {canBulkDelete && (
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label={fmt(dict.students.selectTraineeAria, { code: s.studentId })}
                          checked={activeSelectedIds.includes(s.id)}
                          onChange={() => toggleOneDeletable(s.id)}
                          className="h-4 w-4 rounded border-slate-300 accent-rose-600"
                        />
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[#0f1528]">
                      <Link
                        href={`/students/${s.id}`}
                        className="transition hover:text-[#5138ee] hover:underline"
                      >
                        {s.studentId}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/students/${s.id}`}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#0f1528] transition hover:text-[#5138ee] hover:underline"
                      >
                        <span>{getStudentFullName(s)}</span>
                        <LinkPendingSpinner className="h-3.5 w-3.5 text-[#5138ee]" />
                      </Link>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">{s.phone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {translateMachinery(dict, s.machineryCategory)}
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums"
                      title={formatAddisDateTime(s.registeredAt)}
                    >
                      {formatAddisDate(s.registeredAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <StatusPill status={s.status} />
                        {hasRejected && (
                          <Link
                            href={`/students/${s.id}`}
                            title={fmt(dict.students.rejectedPaymentTooltip, {
                              count: rejectedCount,
                            })}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 transition hover:bg-rose-100"
                          >
                            <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {rejectedCount === 1
                                ? dict.students.rejectedPaymentSingle
                                : fmt(dict.students.rejectedPaymentCount, {
                                    count: rejectedCount,
                                  })}
                            </span>
                          </Link>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {formatETB(s.totalFee)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-medium text-emerald-600 tabular-nums">
                      {formatETB(s.verifiedPaidAmount)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        Money.isZero(s.remainingBalance) ? 'text-emerald-600' : 'text-amber-700'
                      }`}
                    >
                      {formatETB(s.remainingBalance)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={s.status === 'CANCELLED' || s.status === 'ARCHIVED'}
                        title={
                          s.status === 'CANCELLED' || s.status === 'ARCHIVED'
                            ? fmt(dict.students.paymentsDisabledForStatus, {
                                status: translateStatus(dict, s.status),
                              })
                            : undefined
                        }
                        onClick={() => setPaymentStudent(s)}
                        className="btn-secondary h-8 px-3 py-0 text-[11.5px]"
                      >
                        <Wallet className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>{dict.students.pay}</span>
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-[#eef2f6] md:hidden">
            {students.map((s) => {
              const rejectedCount = s.rejectedPaymentCount ?? 0;
              const hasRejected = rejectedCount > 0;
              return (
              <div
                key={s.id}
                className={`space-y-3 p-4 text-xs ${
                  hasRejected ? 'bg-rose-50/40 shadow-[inset_3px_0_0_#e11d48]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {canBulkDelete && (
                      <input
                        type="checkbox"
                        aria-label={fmt(dict.students.selectTraineeAria, { code: s.studentId })}
                        checked={activeSelectedIds.includes(s.id)}
                        onChange={() => toggleOneDeletable(s.id)}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-rose-600"
                      />
                    )}
                    <div className="min-w-0">
                    <Link
                      href={`/students/${s.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f1528] hover:text-[#5138ee]"
                    >
                      <span>{getStudentFullName(s)}</span>
                      <LinkPendingSpinner className="h-3.5 w-3.5 text-[#5138ee]" />
                    </Link>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {s.studentId}
                      {s.machineryCategory
                        ? ` · ${translateMachinery(dict, s.machineryCategory)}`
                        : ''}{' '}
                      · {formatAddisDate(s.registeredAt)}
                    </p>
                  </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusPill status={s.status} />
                    {hasRejected && (
                      <Link
                        href={`/students/${s.id}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700"
                      >
                        <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          {rejectedCount === 1
                            ? dict.students.rejectedPaymentSingle
                            : fmt(dict.students.rejectedPaymentCount, {
                                count: rejectedCount,
                              })}
                        </span>
                      </Link>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f8f9fc] px-3 py-2 text-[11.5px]">
                  <div>
                    <span className="text-slate-400">{dict.students.verified}</span>
                    <p className="font-mono font-semibold text-emerald-600 tabular-nums">
                      {formatETB(s.verifiedPaidAmount)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400">{dict.students.columns.remaining}</span>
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
                  <span>{dict.students.recordPayment}</span>
                </button>
              </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-[#e6eaf2] bg-[#fafbfd] px-5 py-3 text-xs text-slate-500">
            <span className="font-mono font-medium tabular-nums">
              {fmt(dict.common.rangeOf, { start: startIdx, end: endIdx, total })}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.previous}
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParam('page', String(page + 1))}
                className="btn-secondary h-8 px-3 py-0"
              >
                {dict.common.next}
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
      <PermanentDeleteDialog
        targets={selectedStudents}
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onSuccess={() => {
          setBulkDeleteOpen(false);
          setSelectedIds([]);
        }}
      />
    </div>
  );
}
